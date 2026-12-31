import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Navigation,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import {
  AppDatabaseState,
  RouteCoordinate,
  RunSession,
} from '../../core/types';
import { getTodayDateStr } from '../../core/storage';
import {
  buildVitalWindowSeries,
  calculateHaversineKm,
  formatPace,
  formatRunDuration,
} from '../../core/vitalEngine';
import { SetupModal } from '../../components/SetupModal';

interface RunningEngineViewProps {
  db: AppDatabaseState;
  onSaveRun: (run: RunSession) => void;
  onDeleteRun: (runId: string) => void;
}

export const RunningEngineView: React.FC<RunningEngineViewProps> = ({
  db,
  onSaveRun,
  onDeleteRun,
}) => {
  const [permissionState, setPermissionState] = useState<string>('checking');
  const [trackingStatus, setTrackingStatus] = useState<'idle' | 'running' | 'paused'>('idle');
  const [activityMode, setActivityMode] = useState<'running' | 'walking'>('running');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [routePoints, setRoutePoints] = useState<RouteCoordinate[]>([]);
  const [distanceKm, setDistanceKm] = useState(0);
  const [gpsNotice, setGpsNotice] = useState('');
  const [startedAtIso, setStartedAtIso] = useState('');
  const [lastCompletedSummary, setLastCompletedSummary] = useState<RunSession | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'running' | 'walking'>('all');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    db.vitalPro.runs[0]?.id || null
  );
  const MIN_RUN_ELAPSED_SECS = 15;
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shortRunWarning, setShortRunWarning] = useState(false);

  // Manual workout entry state
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDate, setManualDate] = useState(getTodayDateStr());
  const [manualMode, setManualMode] = useState<'running' | 'walking'>('running');
  const [manualKm, setManualKm] = useState('3.0');
  const [manualMinutes, setManualMinutes] = useState('22');
  const [manualNotes, setManualNotes] = useState('');

  // Chart window
  const [chartWindow, setChartWindow] = useState<'7d' | '30d'>('7d');

  const watchIdRef = useRef<number | null>(null);
  const lastPointRef = useRef<RouteCoordinate | null>(null);
  const fallbackAttemptedRef = useRef(false);
  const mountedRef = useRef(true);
  const gpsWatchSeqRef = useRef(0);
  const trackingStatusRef = useRef(trackingStatus);
  trackingStatusRef.current = trackingStatus;
  const lastSavedStampRef = useRef<string>('');
  const [liveAccuracyM, setLiveAccuracyM] = useState<number | null>(null);
  const [gpsChecking, setGpsChecking] = useState(false);

  useEffect(() => {
    let permStatus: PermissionStatus | null = null;
    const onChange = () => {
      if (permStatus && mountedRef.current) {
        setPermissionState(permStatus.state);
      }
    };
    async function checkGeo() {
      if (!('geolocation' in navigator)) {
        setPermissionState('unsupported');
        return;
      }
      try {
        if (navigator.permissions) {
          const res = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          if (!mountedRef.current) return;
          permStatus = res;
          setPermissionState(res.state);
          res.addEventListener?.('change', onChange);
        } else if (mountedRef.current) {
          setPermissionState('prompt');
        }
      } catch {
        if (mountedRef.current) setPermissionState('prompt');
      }
    }
    void checkGeo();
    return () => {
      if (permStatus) {
        permStatus.removeEventListener?.('change', onChange);
      }
    };
  }, []);

  // Elapsed timer while actively running
  useEffect(() => {
    if (trackingStatus !== 'running') return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [trackingStatus]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      gpsWatchSeqRef.current += 1;
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const stopWatcher = () => {
    gpsWatchSeqRef.current += 1;
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const requestNativeLocationPermission = async (): Promise<'granted' | 'denied' | 'prompt'> => {
    try {
      const cap = (window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: {
            Geolocation?: {
              requestPermissions?: (opts?: { permissions?: string[] }) => Promise<{ location?: string; coarseLocation?: string }>;
            };
          };
        };
      }).Capacitor;
      if (cap?.isNativePlatform?.() && cap.Plugins?.Geolocation?.requestPermissions) {
        const res = await cap.Plugins.Geolocation.requestPermissions({
          permissions: ['location', 'coarseLocation'],
        });
        if (res.location === 'granted' || res.coarseLocation === 'granted') {
          setPermissionState('granted');
          return 'granted';
        }
        if (res.location === 'denied' && res.coarseLocation === 'denied') {
          setPermissionState('denied');
          return 'denied';
        }
      }
    } catch {
      // Fall through to standard Web Geolocation prompt
    }
    return 'prompt';
  };

  const handlePositionFix = (pos: GeolocationPosition, recordDistance: boolean) => {
    const acc = Math.round(pos.coords.accuracy || 0);
    setPermissionState('granted');
    setLiveAccuracyM(acc);
    setGpsNotice(`GPS locked · ±${acc}m accuracy`);

    if (!recordDistance || trackingStatusRef.current !== 'running') return;
    const point: RouteCoordinate = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      timestamp: pos.timestamp || Date.now(),
      accuracyMeters: pos.coords.accuracy,
    };

    const prevPoint = lastPointRef.current;
    if (!prevPoint) {
      lastPointRef.current = point;
      setRoutePoints([point]);
      return;
    }

    // Ignore wild low-accuracy jumps after first lock
    if (acc > 85) return;

    const stepKm = calculateHaversineKm(prevPoint, point);
    // Filter stationary GPS jitter under 4 meters
    if (stepKm < 0.004) return;
    // Ignore impossible single-step spikes (> 250m between consecutive pings)
    if (stepKm > 0.25 && acc > 30) return;

    lastPointRef.current = point;
    setDistanceKm((d) => Math.round((d + stepKm) * 1000) / 1000);
    setRoutePoints((prev) => [...prev, point]);
  };

  const beginGpsWatch = async (useHighAccuracy = true) => {
    if (!('geolocation' in navigator)) {
      setPermissionState('unsupported');
      setGpsNotice('GPS location is not available on this device. Use Manual Run entry.');
      return;
    }
    stopWatcher();
    const watchSeq = gpsWatchSeqRef.current;
    const nativeStatus = await requestNativeLocationPermission();
    if (!mountedRef.current || watchSeq !== gpsWatchSeqRef.current) return;
    if (nativeStatus === 'denied') {
      setGpsNotice('Location permission denied. Enable Location in Phone Settings → LEARVEXA → Permissions.');
      return;
    }

    setGpsNotice(useHighAccuracy ? 'Searching for GPS signal...' : 'Switching to balanced location...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => handlePositionFix(pos, true),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionState('denied');
          setGpsNotice(
            'Location permission blocked. Allow Location permission in App / Browser settings, then tap Enable GPS.'
          );
          return;
        }
        // Automatically fall back to network/balanced accuracy if high-accuracy GPS times out indoors
        if (useHighAccuracy && !fallbackAttemptedRef.current) {
          fallbackAttemptedRef.current = true;
          void beginGpsWatch(false);
          return;
        }
        setGpsNotice(
          'Weak GPS signal. Step outdoors under open sky or turn ON Phone Location (GPS).'
        );
      },
      {
        enableHighAccuracy: useHighAccuracy,
        maximumAge: useHighAccuracy ? 2000 : 10000,
        timeout: useHighAccuracy ? 12000 : 15000,
      }
    );
  };

  const handleCheckGps = async () => {
    if (!('geolocation' in navigator)) {
      setPermissionState('unsupported');
      setGpsNotice('GPS is not supported on this device.');
      return;
    }
    setGpsChecking(true);
    setGpsNotice('Checking GPS & requesting permission...');
    const nativeStatus = await requestNativeLocationPermission();
    if (nativeStatus === 'denied') {
      setGpsChecking(false);
      setGpsNotice('Location denied. Turn ON Location in Phone Settings → Apps → LEARVEXA → Permissions.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsChecking(false);
        handlePositionFix(pos, false);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsChecking(false);
          setPermissionState('denied');
          setGpsNotice('Location permission denied. Allow Location in device/browser settings.');
          return;
        }
        // Retry once with balanced accuracy
        navigator.geolocation.getCurrentPosition(
          (pos2) => {
            setGpsChecking(false);
            handlePositionFix(pos2, false);
          },
          () => {
            setGpsChecking(false);
            setGpsNotice('Turn ON device Location (GPS) and try again outdoors.');
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 15000 }
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  const handleStartRun = () => {
    lastPointRef.current = null;
    fallbackAttemptedRef.current = false;
    setShortRunWarning(false);
    setRoutePoints([]);
    setDistanceKm(0);
    setElapsedSeconds(0);
    setStartedAtIso(new Date().toISOString());
    setTrackingStatus('running');
    void beginGpsWatch(true);
  };

  const handlePauseToggle = () => {
    if (trackingStatus === 'running') {
      stopWatcher();
      setTrackingStatus('paused');
      setGpsNotice('Paused · GPS stopped');
    } else if (trackingStatus === 'paused') {
      lastPointRef.current = null;
      fallbackAttemptedRef.current = false;
      setShortRunWarning(false);
      setTrackingStatus('running');
      void beginGpsWatch(true);
    }
  };

  const handleDiscardRun = () => {
    stopWatcher();
    setTrackingStatus('idle');
    setElapsedSeconds(0);
    setDistanceKm(0);
    setRoutePoints([]);
    setStartedAtIso('');
    setShortRunWarning(false);
    setGpsNotice('Short session discarded (not saved).');
  };

  const handleFinishRun = () => {
    if (elapsedSeconds < MIN_RUN_ELAPSED_SECS) {
      stopWatcher();
      if (trackingStatus === 'running') setTrackingStatus('paused');
      setShortRunWarning(true);
      setGpsNotice(`Run at least ${MIN_RUN_ELAPSED_SECS}s to save a timed session, or use Manual Entry.`);
      return;
    }
    stopWatcher();
    setShortRunWarning(false);
    const startKey = startedAtIso || `${getTodayDateStr()}_${elapsedSeconds}`;
    if (lastSavedStampRef.current === startKey) return;
    lastSavedStampRef.current = startKey;

    const finalSecs = elapsedSeconds;
    const avgSpeedKmh =
      finalSecs > 0 ? Math.round((distanceKm / (finalSecs / 3600)) * 100) / 100 : 0;
    const avgPaceSecPerKm =
      distanceKm >= 0.05 ? Math.round(finalSecs / distanceKm) : null;

    const newRun: RunSession = {
      id: `run_${Date.now()}`,
      date: getTodayDateStr(),
      startedAt: startedAtIso || new Date().toISOString(),
      endedAt: new Date().toISOString(),
      durationSeconds: finalSecs,
      distanceKm: Math.round(distanceKm * 100) / 100,
      avgPaceSecPerKm,
      avgSpeedKmh,
      activityMode,
      source: 'gps',
      routePoints,
      notes:
        routePoints.length > 0
          ? `GPS ${activityMode} (${routePoints.length} coordinates)`
          : `Timed ${activityMode} without GPS fix (indoors/denied)`,
    };
    onSaveRun(newRun);
    setSelectedRunId(newRun.id);
    setLastCompletedSummary(newRun);
    setTrackingStatus('idle');
    setElapsedSeconds(0);
    setDistanceKm(0);
    setRoutePoints([]);
    setGpsNotice(`${activityMode === 'walking' ? 'Walk' : 'Run'} saved locally.`);
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    const km = Math.max(0, Number(manualKm));
    const mins = Math.max(1, Number(manualMinutes));
    const secs = Math.round(mins * 60);
    const dedupKey = `manual_${manualDate}_${manualMode}_${km}_${secs}`;
    if (lastSavedStampRef.current === dedupKey) {
      setGpsNotice('Duplicate submission skipped.');
      return;
    }
    lastSavedStampRef.current = dedupKey;

    const avgSpeedKmh = secs > 0 ? Math.round((km / (secs / 3600)) * 100) / 100 : 0;
    const avgPaceSecPerKm = km >= 0.05 ? Math.round(secs / km) : null;
    const nowIso = new Date().toISOString();

    const manualRun: RunSession = {
      id: `run_${Date.now()}`,
      date: manualDate || getTodayDateStr(),
      startedAt: nowIso,
      endedAt: nowIso,
      durationSeconds: secs,
      distanceKm: Math.round(km * 100) / 100,
      avgPaceSecPerKm,
      avgSpeedKmh,
      activityMode: manualMode,
      source: 'manual',
      routePoints: [],
      notes: manualNotes.trim() || `Manual ${manualMode} entry`,
    };
    onSaveRun(manualRun);
    setSelectedRunId(manualRun.id);
    setLastCompletedSummary(manualRun);
    setShowManualForm(false);
    setManualNotes('');
  };

  const liveSpeedKmh =
    elapsedSeconds > 5 && distanceKm > 0
      ? Math.round((distanceKm / (elapsedSeconds / 3600)) * 10) / 10
      : 0;
  const livePaceSec =
    distanceKm >= 0.05 && elapsedSeconds > 0
      ? Math.round(elapsedSeconds / distanceKm)
      : null;

  const selectedRun =
    db.vitalPro.runs.find((r) => r.id === selectedRunId) || db.vitalPro.runs[0] || null;

  const mapPoints =
    trackingStatus !== 'idle' && routePoints.length > 0
      ? routePoints
      : selectedRun?.routePoints || [];

  const svgPathData = useMemo(() => {
    if (mapPoints.length < 2) return null;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const p of mapPoints) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    }
    const latSpan = Math.max(0.0002, maxLat - minLat);
    const lngSpan = Math.max(0.0002, maxLng - minLng);

    const coords = mapPoints.map((p) => {
      const x = 24 + ((p.lng - minLng) / lngSpan) * 252;
      const y = 136 - ((p.lat - minLat) / latSpan) * 112;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const first = coords[0].split(',').map(Number);
    const last = coords[coords.length - 1].split(',').map(Number);
    return {
      polyline: coords.join(' '),
      startX: first[0],
      startY: first[1],
      endX: last[0],
      endY: last[1],
    };
  }, [mapPoints]);

  const chartSeries = buildVitalWindowSeries(
    db.vitalPro,
    chartWindow === '7d' ? 7 : 30
  );
  const maxChartKm = Math.max(1, ...chartSeries.map((d) => d.runKm));

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 pb-4">
        <h2 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
          Run &amp; Walk
        </h2>

        <button
          type="button"
          onClick={() => setShowManualForm(!showManualForm)}
          className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 text-blue-600 dark:text-cyan-400" />
          Log Manual Run / Walk
        </button>
      </div>

      {/* Session Summary Card */}
      {lastCompletedSummary && (
        <div className="rounded-2xl bg-white dark:bg-[#101726] border border-emerald-500/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Session Summary · {lastCompletedSummary.activityMode === 'walking' ? 'Walking' : 'Running'}
            </p>
            <p className="text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {lastCompletedSummary.distanceKm.toFixed(2)} km in{' '}
              {formatRunDuration(lastCompletedSummary.durationSeconds)} · Pace{' '}
              {formatPace(lastCompletedSummary.avgPaceSecPerKm)} ·{' '}
              {lastCompletedSummary.avgSpeedKmh.toFixed(1)} km/h
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLastCompletedSummary(null)}
            className="min-h-[36px] px-3.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] text-xs font-medium text-slate-600 dark:text-slate-300 self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Manual Run/Walk Entry Popup */}
      <SetupModal
        open={showManualForm}
        title="Manual Workout Entry"
        subtitle="Log a run or walk without live GPS"
        onClose={() => setShowManualForm(false)}
        onSubmit={handleSaveManual}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] flex-1 sm:flex-none px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold"
            >
              Save Manual Entry
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#929B9B] mb-1">Activity</label>
            <select
              value={manualMode}
              onChange={(e) => setManualMode(e.target.value as 'running' | 'walking')}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
            >
              <option value="running">Running</option>
              <option value="walking">Walking</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#929B9B] mb-1">Date</label>
            <input
              type="date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929B9B] mb-1">Distance (km)</label>
            <input
              type="number"
              step="0.05"
              min="0"
              max="100"
              value={manualKm}
              onChange={(e) => setManualKm(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#929B9B] mb-1">Duration (mins)</label>
            <input
              type="number"
              min="1"
              max="600"
              value={manualMinutes}
              onChange={(e) => setManualMinutes(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-[#929B9B] mb-1">Notes</label>
          <input
            type="text"
            value={manualNotes}
            onChange={(e) => setManualNotes(e.target.value)}
            placeholder="Track / Park / Walk"
            className="w-full min-h-[42px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
          />
        </div>
      </SetupModal>

      {/* Live GPS Session Console + Route Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                <Navigation className="w-4 h-4 text-cyan-500" />
                {permissionState === 'denied'
                  ? 'Location blocked'
                  : permissionState === 'unsupported'
                  ? 'GPS unavailable'
                  : liveAccuracyM !== null
                  ? `GPS ±${liveAccuracyM}m`
                  : 'GPS Tracker'}
              </span>
              {trackingStatus === 'idle' && (
                <button
                  type="button"
                  onClick={handleCheckGps}
                  disabled={gpsChecking}
                  className="min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-cyan-600 dark:text-cyan-400 disabled:opacity-50"
                >
                  {gpsChecking ? 'Checking...' : permissionState === 'granted' ? 'Refresh GPS' : 'Enable GPS'}
                </button>
              )}
            </div>

            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800">
              {(['running', 'walking'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={trackingStatus !== 'idle'}
                  onClick={() => setActivityMode(mode)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize disabled:opacity-60 ${
                    activityMode === mode
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-slate-200 dark:border-slate-800/80">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Elapsed Time</p>
              <p className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatRunDuration(elapsedSeconds)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Distance</p>
              <p className="mt-1 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                {distanceKm.toFixed(2)} <span className="text-xs font-normal">km</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Avg Pace</p>
              <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatPace(livePaceSec)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Speed</p>
              <p className="mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                {liveSpeedKmh.toFixed(1)} <span className="text-xs font-normal">km/h</span>
              </p>
            </div>
          </div>

          {gpsNotice && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
              {permissionState === 'denied' || permissionState === 'unsupported' ? (
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
              )}
              <span>{gpsNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {trackingStatus === 'idle' ? (
              <button
                type="button"
                onClick={handleStartRun}
                className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Start {activityMode === 'walking' ? 'Walking' : 'Running'} Tracker
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="min-h-[46px] px-5 rounded-xl bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-2"
                >
                  {trackingStatus === 'running' ? (
                    <>
                      <Pause className="w-4 h-4 text-blue-500" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 text-cyan-500" />
                      Resume
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleFinishRun}
                  className="min-h-[46px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-45"
                >
                  <Square className="w-4 h-4 fill-current" />
                  Finish &amp; Save {activityMode === 'walking' ? 'Walk' : 'Run'}
                </button>
              </>
            )}
          </div>
          {trackingStatus !== 'idle' && elapsedSeconds < MIN_RUN_ELAPSED_SECS && !shortRunWarning && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Minimum {MIN_RUN_ELAPSED_SECS}s required before saving as a timed session ({MIN_RUN_ELAPSED_SECS - elapsedSeconds}s left).
            </p>
          )}
          {shortRunWarning && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 space-y-2.5 text-xs">
              <p className="text-amber-800 dark:text-amber-200 font-medium">
                Session is under {MIN_RUN_ELAPSED_SECS} seconds ({elapsedSeconds}s elapsed) — too short to save as a completed {activityMode}.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="min-h-[40px] px-3.5 rounded-lg bg-blue-600 text-white font-semibold"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={handleDiscardRun}
                  className="min-h-[40px] px-3.5 rounded-lg bg-red-600 text-white font-semibold"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDiscardRun();
                    setManualMode(activityMode);
                    setShowManualForm(true);
                  }}
                  className="min-h-[40px] px-3.5 rounded-lg bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Manual Entry
                </button>
              </div>
            </div>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            GPS accuracy varies indoors or near tall buildings ({routePoints.length} points collected). Browser GPS runs while this screen stays open; background tracking when minimized is not supported in web mode.
          </p>
        </div>

        {/* GPS Coordinate Route Trace Visualizer */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                GPS Route Trace
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {trackingStatus !== 'idle'
                ? 'Live session'
                : selectedRun
                ? selectedRun.date
                : 'No route'}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 h-44 flex items-center justify-center overflow-hidden">
            {svgPathData ? (
              <svg viewBox="0 0 300 160" className="w-full h-full">
                <polyline
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={svgPathData.polyline}
                />
                <circle cx={svgPathData.startX} cy={svgPathData.startY} r="5" fill="#3B82F6" />
                <circle cx={svgPathData.endX} cy={svgPathData.endY} r="5" fill="#00D68F" />
              </svg>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 px-6 text-center leading-relaxed">
                Start an outdoor GPS run with location permission granted to plot your real lat/lng coordinate route here.
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            LEARVEXA records strictly real coordinates from device GPS—no synthetic or simulated routes are ever generated.
          </p>
        </div>
      </div>

      {/* Weekly / Monthly Distance Chart + Running History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Running Distance Chart
            </h2>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800">
              {(['7d', '30d'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setChartWindow(w)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono ${
                    chartWindow === w
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end gap-1.5 h-36 pt-2">
            {chartSeries.map((day) => {
              const hPct =
                day.runKm > 0
                  ? Math.max(10, Math.round((day.runKm / maxChartKm) * 100))
                  : 4;
              return (
                <div
                  key={day.date}
                  className="flex-1 h-full flex flex-col justify-end items-center gap-1"
                  title={`${day.date}: ${day.runKm} km`}
                >
                  <div className="w-full flex-1 flex items-end bg-slate-100 dark:bg-[#0B111E] rounded-sm overflow-hidden">
                    <div
                      className={`w-full rounded-sm ${
                        day.runKm > 0
                          ? 'bg-cyan-500'
                          : 'bg-slate-300/40 dark:bg-slate-700/30'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Total ({chartWindow}):{' '}
            {chartSeries.reduce((a, d) => a + d.runKm, 0).toFixed(2)} km
          </p>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#101726] border border-slate-200 dark:border-slate-800/80 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Running &amp; Walking History
            </h2>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B111E] border border-slate-200 dark:border-slate-800 text-xs">
              {(['all', 'running', 'walking'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setHistoryFilter(f)}
                  className={`px-2.5 py-1 rounded-md capitalize ${
                    historyFilter === f
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {db.vitalPro.runs.filter((r) =>
            historyFilter === 'all'
              ? true
              : historyFilter === 'walking'
              ? r.activityMode === 'walking'
              : r.activityMode !== 'walking'
          ).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
              No {historyFilter === 'all' ? 'running or walking' : historyFilter} sessions recorded yet. Start a live GPS tracker session or log a workout manually.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80 max-h-72 overflow-y-auto pr-1">
              {db.vitalPro.runs
                .filter((r) =>
                  historyFilter === 'all'
                    ? true
                    : historyFilter === 'walking'
                    ? r.activityMode === 'walking'
                    : r.activityMode !== 'walking'
                )
                .map((run) => (
                <div
                  key={run.id}
                  onClick={() => setSelectedRunId(run.id)}
                  className={`py-3 px-2 rounded-lg flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    selectedRunId === run.id
                      ? 'bg-blue-500/8 dark:bg-blue-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-[#0B111E]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {run.date} · {run.activityMode === 'walking' ? 'Walk' : 'Run'} · {run.source === 'gps' ? 'GPS' : 'Manual'} ·{' '}
                      {formatRunDuration(run.durationSeconds)}
                    </div>
                    <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                      {run.distanceKm.toFixed(2)} km · {formatPace(run.avgPaceSecPerKm)} ·{' '}
                      {run.avgSpeedKmh.toFixed(1)} km/h
                    </p>
                    {run.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {run.notes}
                      </p>
                    )}
                  </div>

                  {confirmDeleteId === run.id ? (
                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteRun(run.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(run.id);
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-500 shrink-0"
                      aria-label="Delete run"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
