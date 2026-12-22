import {
  AppDatabaseState,
  BreathingSessionType,
  PhysicalActivityType,
  RouteCoordinate,
  VitalProState,
  YogaCategory,
} from './types';
import { getTodayDateStr } from './storage';

/**
 * Haversine great-circle distance in kilometers between two GPS coordinates.
 */
export function calculateHaversineKm(a: RouteCoordinate, b: RouteCoordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth mean radius km
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function calculateTotalRouteDistanceKm(points: RouteCoordinate[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += calculateHaversineKm(points[i - 1], points[i]);
  }
  return Math.round(total * 1000) / 1000;
}

export function formatPace(secPerKm: number | null): string {
  if (secPerKm === null || !Number.isFinite(secPerKm) || secPerKm <= 0) {
    return '—';
  }
  const clamped = Math.min(3599, Math.round(secPerKm));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

export function formatRunDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function computeSleepDurationMinutes(bedHHMM: string, wakeHHMM: string): number {
  const [bh, bm] = bedHHMM.split(':').map(Number);
  const [wh, wm] = wakeHHMM.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => Number.isNaN(n))) return 0;
  const bedMins = bh * 60 + bm;
  let wakeMins = wh * 60 + wm;
  if (wakeMins <= bedMins) {
    wakeMins += 24 * 60;
  }
  return Math.max(0, Math.min(24 * 60, wakeMins - bedMins));
}

export interface YogaPoseDefinition {
  id: string;
  name: string;
  sanskritName: string;
  hindiName: string;
  category: YogaCategory;
  difficulty: 'Beginner' | 'Gentle';
  suggestedMinutes: number;
  imageUrl?: string;
  diagramType: 'standing' | 'seated' | 'child' | 'cat_cow' | 'desk' | 'wall' | 'twist';
  englishExplanation: string;
  hindiExplanation: string;
  steps: string[];
  precautions: string[];
}

export const YOGA_CATEGORIES: YogaCategory[] = [
  'Beginner Yoga',
  'Morning Yoga',
  'Evening Relaxation',
  'Posture & Mobility',
  'Gentle Stretching',
  'Desk Yoga',
  'Recovery Sessions',
];

export const YOGA_POSES: YogaPoseDefinition[] = [
  {
    id: 'pose_tadasana',
    name: 'Mountain Pose & Overhead Reach',
    sanskritName: 'Tadasana (Urdhva Hastasana)',
    hindiName: 'ताड़ासन (ऊर्ध्व हस्तासन)',
    category: 'Beginner Yoga',
    difficulty: 'Beginner',
    suggestedMinutes: 4,
    imageUrl: '/src/assets/images/yoga_morning_flow_1797326293239.jpg',
    diagramType: 'standing',
    englishExplanation:
      'Foundational upright alignment posture that lengthens the spine, opens the ribcage, and resets shoulder slouch after desk study.',
    hindiExplanation:
      'यह एक सरल और आधारभूत योगासन है जो रीढ़ की हड्डी को सीधा करता है, कंधों के झुकाव को ठीक करता है और लंबे समय तक बैठकर पढ़ने के बाद शरीर में नई ऊर्जा भरता है।',
    steps: [
      'Stand with feet hip-width apart and weight balanced evenly across both heels and toes.',
      'Inhale gently as you raise both arms overhead with relaxed shoulders away from your ears.',
      'Hold steady for 4–6 calm breaths, gazing forward softly.',
    ],
    precautions: [
      'Keep knees softly unlocked if you experience lower-back tightness.',
      'Stop immediately if you feel dizziness or shoulder impingement.',
    ],
  },
  {
    id: 'pose_vrikshasana',
    name: 'Tree Pose Balance',
    sanskritName: 'Vrikshasana',
    hindiName: 'वृक्षासन',
    category: 'Morning Yoga',
    difficulty: 'Beginner',
    suggestedMinutes: 4,
    imageUrl: '/src/assets/images/yoga_morning_flow_1797326293239.jpg',
    diagramType: 'standing',
    englishExplanation:
      'Calm single-leg standing balance pose that sharpens mental steadiness, strengthens ankles, and encourages upright posture before morning study.',
    hindiExplanation:
      'वृक्षासन संतुलन और एकाग्रता बढ़ाने वाला अभ्यास है। यह टखनों को मजबूत करता है और सुबह की पढ़ाई से पहले मन को स्थिर करता है।',
    steps: [
      'Stand tall in Mountain Pose near a wall or chair for optional light support.',
      'Shift weight evenly onto your left foot and place your right foot gently on your inner ankle or calf (avoid pressing directly onto the knee joint).',
      'Bring palms together at the chest or overhead for 4–5 calm breaths, then switch sides.',
    ],
    precautions: [
      'Never rest your raised foot directly against the side of the standing knee.',
      'Keep a chair or wall within reach if balance feels unsteady.',
    ],
  },
  {
    id: 'pose_bhujangasana',
    name: 'Gentle Cobra Pose',
    sanskritName: 'Bhujangasana (Low Lift)',
    hindiName: 'भुजंगासन (सहज रूप)',
    category: 'Posture & Mobility',
    difficulty: 'Beginner',
    suggestedMinutes: 4,
    imageUrl: '/src/assets/images/yoga_posture_mobility_1797326295557.jpg',
    diagramType: 'cat_cow',
    englishExplanation:
      'Gentle chest-opening spinal extension that counters forward desk hunching without compressing the lower back.',
    hindiExplanation:
      'लंबे समय तक झुककर पढ़ने के बाद छाती और रीढ़ के ऊपरी हिस्से को आराम देने वाला सरल अभ्यास। कमर पर बिना अधिक दबाव डाले धीरे-धीरे करें।',
    steps: [
      'Lie comfortably on your belly with forehead resting on the mat and palms placed beneath your shoulders.',
      'Press tops of your feet softly down and inhale to lift only your chest a comfortable few inches, keeping elbows bent.',
      'Hold for 3–4 smooth breaths, then lower slowly on an exhale.',
    ],
    precautions: [
      'Keep lower ribs close to the mat; stop if you feel any pinching in the lower lumbar spine.',
      'Avoid straining the neck upward—look slightly ahead on the floor.',
    ],
  },
  {
    id: 'pose_vajrasana',
    name: 'Seated Thunderbolt Posture',
    sanskritName: 'Vajrasana',
    hindiName: 'वज्रासन',
    category: 'Beginner Yoga',
    difficulty: 'Gentle',
    suggestedMinutes: 5,
    imageUrl: '/src/assets/images/yoga_gentle_stretch_1797326295595.jpg',
    diagramType: 'seated',
    englishExplanation:
      'Upright kneeling posture traditionally practiced after meals or as a quiet seated base for mindful breathing.',
    hindiExplanation:
      'वज्रासन एक शांत बैठने की मुद्रा है जो रीढ़ को सीधा रखती है और भोजन के बाद हल्के विश्राम व ध्यान लगाने में सहायक होती है।',
    steps: [
      'Kneel on a padded mat or folded blanket with big toes touching behind you.',
      'Sit hips comfortably back onto your heels with spine upright and hands resting on thighs.',
      'Breathe slowly and naturally for 3–5 minutes.',
    ],
    precautions: [
      'Place a folded cushion between hips and heels if knees or ankles feel tight.',
      'Skip this pose if you have knee pain or recent ankle sprains.',
    ],
  },
  {
    id: 'pose_surya_slow',
    name: 'Gentle Sun Salutation Flow',
    sanskritName: 'Surya Namaskar (Beginner Pace)',
    hindiName: 'सूर्य नमस्कार (सहज गति)',
    category: 'Morning Yoga',
    difficulty: 'Beginner',
    suggestedMinutes: 8,
    imageUrl: '/src/assets/images/yoga_morning_flow_1797326293239.jpg',
    diagramType: 'standing',
    englishExplanation:
      'Smooth morning sequence combining standing reach, soft forward fold, and gentle back extension to wake up circulation before study.',
    hindiExplanation:
      'सुबह के समय किया जाने वाला यह प्रवाह पूरे शरीर के जोड़ों को जगाता है, रक्त संचार बढ़ाता है और पढ़ाई शुरू करने से पहले मन को एकाग्र करता है।',
    steps: [
      'Start upright in Mountain Pose with palms together at the chest.',
      'Inhale, sweep arms up; exhale, bend knees slightly and hinge gently into a forward fold.',
      'Step back comfortably, lower knees if needed, and return slowly to standing.',
    ],
    precautions: [
      'Bend knees generously during forward folds if hamstrings are stiff.',
      'Avoid fast jerking transitions early in the morning.',
    ],
  },
  {
    id: 'pose_balasana',
    name: 'Child’s Pose Wind-Down',
    sanskritName: 'Balasana',
    hindiName: 'बालासन',
    category: 'Evening Relaxation',
    difficulty: 'Gentle',
    suggestedMinutes: 5,
    imageUrl: '/src/assets/images/yoga_evening_calm_1797326294405.jpg',
    diagramType: 'child',
    englishExplanation:
      'Restorative resting posture that releases lower-back tension, softens neck stiffness, and signals the nervous system to unwind before sleep.',
    hindiExplanation:
      'बालासन एक शांत विश्राम आसन है जो कमर और गर्दन के तनाव को कम करता है तथा रात में सोने से पहले मानसिक थकान को शांत करता है।',
    steps: [
      'Kneel comfortably on a mat or folded blanket with big toes touching.',
      'Sit hips back toward heels and fold torso forward, resting forehead on the mat or stacked hands.',
      'Breathe slowly into the upper back for 6–10 unhurried breaths.',
    ],
    precautions: [
      'Place a rolled towel under ankles or behind knees if knee flexion feels tight.',
      'Skip deep knee bending if you have an active knee injury.',
    ],
  },
  {
    id: 'pose_cat_cow',
    name: 'Cat–Cow Spine Mobility',
    sanskritName: 'Marjaryasana – Bitilasana',
    hindiName: 'मार्जरीआसन (बिल्ली-गाय मुद्रा)',
    category: 'Posture & Mobility',
    difficulty: 'Gentle',
    suggestedMinutes: 5,
    imageUrl: '/src/assets/images/yoga_posture_mobility_1797326295557.jpg',
    diagramType: 'cat_cow',
    englishExplanation:
      'Rhythmic spinal flexion and extension on hands and knees that restores thoracic mobility and relieves stiffness from long study hours.',
    hindiExplanation:
      'यह आसन रीढ़ की हड्डी को लचीला बनाता है और लगातार कुर्सी पर बैठकर पढ़ने से होने वाले पीठ और कमर के कड़ेपन को दूर करता है।',
    steps: [
      'Start on hands and knees with wrists under shoulders and knees under hips.',
      'Inhale to gently drop the belly and lift the chest forward (Cow).',
      'Exhale to round the spine smoothly upward while relaxing the neck (Cat).',
    ],
    precautions: [
      'Use a folded towel under knees or wrists on hard floors.',
      'Move only within a pain-free range of spinal motion.',
    ],
  },
  {
    id: 'pose_neck_mobility',
    name: 'Gentle Neck Mobility Flow',
    sanskritName: 'Greeva Sanchalana',
    hindiName: 'ग्रीवा संचालन (गर्दन का सहज अभ्यास)',
    category: 'Desk Yoga',
    difficulty: 'Gentle',
    suggestedMinutes: 3,
    imageUrl: '/src/assets/images/yoga_desk_break_1797326293827.jpg',
    diagramType: 'desk',
    englishExplanation:
      'Slow, pain-free neck tilts and chin-level turns designed specifically for students reading textbooks or screens at a desk.',
    hindiExplanation:
      'किताबों या स्क्रीन पर लगातार देखने से होने वाली गर्दन की जकड़न को कम करने के लिए धीमा और सुरक्षित अभ्यास।',
    steps: [
      'Sit upright with shoulders dropped gently away from your ears.',
      'Slowly tilt your right ear toward your right shoulder (hold 2 breaths), return center, then switch sides.',
      'Look smoothly left and right horizontally without tilting your head far backward.',
    ],
    precautions: [
      'Avoid full backward neck circles or fast movements.',
      'Stop immediately if you notice tingling, dizziness, or sharp pain.',
    ],
  },
  {
    id: 'pose_paschimottanasana',
    name: 'Seated Back & Hamstring Stretch',
    sanskritName: 'Paschimottanasana (Knees Soft)',
    hindiName: 'पश्चिमोत्तानासन (सरल पीठ खिंचाव)',
    category: 'Gentle Stretching',
    difficulty: 'Beginner',
    suggestedMinutes: 5,
    imageUrl: '/src/assets/images/yoga_gentle_stretch_1797326295595.jpg',
    diagramType: 'seated',
    englishExplanation:
      'Calm seated hamstring and back lengthener performed with soft knees and zero forced pulling.',
    hindiExplanation:
      'पैरों की मांसपेशियों और पीठ के निचले हिस्से को सहज रूप से खींचने वाला आसन। इसे बिना किसी दबाव के धीरे-धीरे करना चाहिए।',
    steps: [
      'Sit upright with legs extended forward and a slight bend in both knees.',
      'Inhale to lengthen the spine tall from the sit bones.',
      'Exhale to hinge gently from the hips, resting hands on shins or thighs.',
    ],
    precautions: [
      'Never round forcefully or yank on feet; keep the stretch mild.',
      'Sit on a folded cushion if your lower back rounds backward.',
    ],
  },
  {
    id: 'pose_desk_twist',
    name: 'Seated Study-Desk Twist',
    sanskritName: 'Parivrtta Sukhasana (Chair Variation)',
    hindiName: 'कुर्सी पर बैठा रीढ़ मोड़ (डेस्क योगा)',
    category: 'Desk Yoga',
    difficulty: 'Gentle',
    suggestedMinutes: 3,
    imageUrl: '/src/assets/images/yoga_desk_break_1797326293827.jpg',
    diagramType: 'desk',
    englishExplanation:
      'Zero-mat study-break rotation right at your chair to release mid-back rigidity, open chest posture, and clear mental fatigue.',
    hindiExplanation:
      'पढ़ाई की मेज़ और कुर्सी पर बैठे-बैठे किया जाने वाला सरल मोड़, जो पीठ के ऊपरी हिस्से की जकड़न कम करता है और ध्यान वापस लाता है।',
    steps: [
      'Sit near the front edge of your chair with both feet flat on the floor.',
      'Inhale tall, then exhale and place right hand gently on the outer left knee or chair back.',
      'Hold 4 calm breaths per side without forcing your neck.',
    ],
    precautions: [
      'Keep hips square on the chair and twist gently from the ribcage.',
      'Avoid twisting deeply if you have acute disc pain.',
    ],
  },
  {
    id: 'pose_viparita_karani',
    name: 'Legs-Up-The-Wall Recovery',
    sanskritName: 'Viparita Karani',
    hindiName: 'विपरीत करणी (विश्राम अभ्यास)',
    category: 'Recovery Sessions',
    difficulty: 'Gentle',
    suggestedMinutes: 7,
    imageUrl: '/src/assets/images/yoga_recovery_pose_1797326293527.jpg',
    diagramType: 'wall',
    englishExplanation:
      'Passive post-run or post-library relaxation exercise that eases tired legs, reduces lower-back load, and promotes deep calm.',
    hindiExplanation:
      'दौड़ने या पूरे दिन लाइब्रेरी में बैठने के बाद पैरों की थकान उतारने और शरीर को शांत करने के लिए यह अत्यंत उपयोगी रिकवरी आसन है।',
    steps: [
      'Sit sideways next to a clear wall and smoothly swing legs upward as you lie back.',
      'Keep knees relaxed and rest arms comfortably at your sides, palms up.',
      'Stay still for 5–10 minutes with slow, natural nasal breathing.',
    ],
    precautions: [
      'Slide a few inches away from the wall if hamstrings pull strongly.',
      'Roll slowly to one side before sitting up so you do not stand too quickly.',
    ],
  },
  {
    id: 'pose_shoulder_opener',
    name: 'Shoulder Mobility & Eagle Arms',
    sanskritName: 'Garudasana Arms',
    hindiName: 'कंधों की गतिशीलता (गरुड़ासन भुजा)',
    category: 'Posture & Mobility',
    difficulty: 'Beginner',
    suggestedMinutes: 3,
    diagramType: 'twist',
    englishExplanation:
      'Targeted shoulder mobility and upper-back stretch ideal after typing, writing notes, or reading PDFs for long sessions.',
    hindiExplanation:
      'कंप्यूटर या किताबों पर लंबे समय तक काम करने के बाद कंधों और ऊपरी पीठ के तनाव को खोलने का सरल अभ्यास।',
    steps: [
      'Sit or stand tall and wrap one arm underneath the other at the elbows.',
      'Gently lift elbows to shoulder height while relaxing the jaw.',
      'Hold 4 slow breaths, then switch which arm is on top.',
    ],
    precautions: [
      'If wrapping forearms feels tight, simply hold opposite shoulders in a gentle hug.',
    ],
  },
  {
    id: 'pose_savasana_relax',
    name: 'Guided Relaxation Pose',
    sanskritName: 'Shavasana',
    hindiName: 'शवासन (गहन विश्राम)',
    category: 'Evening Relaxation',
    difficulty: 'Gentle',
    suggestedMinutes: 5,
    imageUrl: '/src/assets/images/yoga_evening_calm_1797326294405.jpg',
    diagramType: 'child',
    englishExplanation:
      'Still, comfortable rest on the back focusing on relaxing jaw, shoulders, and breath after evening revision.',
    hindiExplanation:
      'पढ़ाई समाप्त करने के बाद पूरे शरीर और मन को शांत करने के लिए किया जाने वाला सरल विश्राम अभ्यास।',
    steps: [
      'Lie comfortably on a flat mat with a small cushion under knees if lower back prefers.',
      'Let feet fall open naturally and rest palms facing upward beside your hips.',
      'Scan from forehead to toes, softening muscle tension for 5 minutes.',
    ],
    precautions: [
      'Practice in a warm, comfortable space and sit up slowly afterward.',
    ],
  },
];

export interface BreathingProtocol {
  id: BreathingSessionType;
  title: string;
  subtitle: string;
  inhaleSec: number;
  softPauseSec: number;
  exhaleSec: number;
  defaultMinutes: number;
  guidance: string;
}

export const BREATHING_PROTOCOLS: BreathingProtocol[] = [
  {
    id: 'pre_study',
    title: 'Study Relaxation & Focus Reset',
    subtitle: '4s inhale · 2s settle · 4s exhale',
    inhaleSec: 4,
    softPauseSec: 2,
    exhaleSec: 4,
    defaultMinutes: 3,
    guidance: 'Steady, comfortable nasal breathing to transition calmly into deep study without strain.',
  },
  {
    id: 'morning_relaxation',
    title: 'Morning Clarity Breathing',
    subtitle: '4s inhale · 1s settle · 4s exhale',
    inhaleSec: 4,
    softPauseSec: 1,
    exhaleSec: 4,
    defaultMinutes: 3,
    guidance: 'Gentle morning wake-up pacing to settle mind and posture before your first study block.',
  },
  {
    id: 'evening_relaxation',
    title: 'Evening Wind-Down Breathing',
    subtitle: '4s inhale · 1s pause · 6s exhale',
    inhaleSec: 4,
    softPauseSec: 1,
    exhaleSec: 6,
    defaultMinutes: 5,
    guidance: 'Slightly longer comfortable exhale signals the body to unwind after evening revision.',
  },
  {
    id: 'post_study',
    title: 'Post-Study Decompression',
    subtitle: '4s inhale · 1s pause · 6s exhale',
    inhaleSec: 4,
    softPauseSec: 1,
    exhaleSec: 6,
    defaultMinutes: 3,
    guidance: 'Release shoulder tension and mental fatigue after exam prep or Focus Lock blocks.',
  },
  {
    id: 'mindfulness',
    title: 'Calm Mindfulness Session',
    subtitle: '5s inhale · 5s exhale',
    inhaleSec: 5,
    softPauseSec: 0,
    exhaleSec: 5,
    defaultMinutes: 5,
    guidance: 'Even, unhurried breath awareness. Keep every breath effortless and natural.',
  },
  {
    id: 'calm_paced',
    title: 'Gentle Rhythm Breathing',
    subtitle: '4s inhale · 2s pause · 4s exhale',
    inhaleSec: 4,
    softPauseSec: 2,
    exhaleSec: 4,
    defaultMinutes: 1,
    guidance: 'Balanced pacing with brief, comfortable pauses—zero prolonged breath-holding.',
  },
];

export interface PhysicalActivityGuide {
  id: PhysicalActivityType;
  title: string;
  defaultMinutes: number;
  categoryLabel: string;
  summary: string;
  instructions: string[];
}

export const PHYSICAL_ACTIVITIES: PhysicalActivityGuide[] = [
  {
    id: 'walking',
    title: 'Brisk or Mindful Walking',
    defaultMinutes: 20,
    categoryLabel: 'Cardio Base',
    summary: 'Low-impact daily movement to boost circulation and clear study fatigue.',
    instructions: [
      'Walk at a comfortable conversational pace with relaxed arms.',
      'Keep eyes looking forward toward the horizon rather than down at a phone.',
    ],
  },
  {
    id: 'light_jogging',
    title: 'Light Recovery Jogging',
    defaultMinutes: 15,
    categoryLabel: 'Aerobic',
    summary: 'Easy-effort jog keeping breathing comfortable and knees soft.',
    instructions: [
      'Begin with 2 minutes of brisk walking first.',
      'Maintain short, light strides rather than pushing speed.',
    ],
  },
  {
    id: 'warmup',
    title: 'Joint Warm-Up Routine',
    defaultMinutes: 5,
    categoryLabel: 'Preparation',
    summary: 'Prepare ankles, hips, shoulders, and wrists before running or exercise.',
    instructions: [
      'Ankle circles (10 each direction), gentle hip hinges, and shoulder rolls.',
      'March in place smoothly for 60 seconds to raise muscle warmth.',
    ],
  },
  {
    id: 'cooldown',
    title: 'Post-Activity Cool-Down',
    defaultMinutes: 5,
    categoryLabel: 'Recovery',
    summary: 'Gradually lower heart rate after running or brisk walks.',
    instructions: [
      'Slow walk for 3 minutes followed by calf and quad stretches.',
      'Finish with 4 calm breaths and sip water.',
    ],
  },
  {
    id: 'mobility',
    title: 'Hip & Spine Mobility',
    defaultMinutes: 8,
    categoryLabel: 'Mobility',
    summary: 'Counteract long library sitting by restoring hip and thoracic range.',
    instructions: [
      'Gentle lunge holds (30s per side) and thoracic rotations.',
      'Move smoothly only within a comfortable, pain-free range.',
    ],
  },
  {
    id: 'balance',
    title: 'Single-Leg & Core Balance',
    defaultMinutes: 5,
    categoryLabel: 'Balance',
    summary: 'Improve ankle stability, body awareness, and coordination near a chair or wall.',
    instructions: [
      'Heel-to-toe tandem walk along a hallway for 60 seconds.',
      'Single-leg stand for 20–30 seconds per side while keeping support close by.',
    ],
  },
  {
    id: 'bodyweight',
    title: 'Beginner Bodyweight Circuit',
    defaultMinutes: 12,
    categoryLabel: 'Strength',
    summary: 'Gentle circuit: wall push-ups, chair squats, and glute bridges at your own pace.',
    instructions: [
      'Perform 2 controlled sets of 8–10 reps with 45s rest between sets.',
      'Never push through joint pain—stop or rest whenever fatigued.',
    ],
  },
  {
    id: 'stretching',
    title: 'Gentle Full-Body Stretching',
    defaultMinutes: 10,
    categoryLabel: 'Flexibility',
    summary: 'Release hamstrings, neck, chest, and lower back tension without bouncing.',
    instructions: [
      'Hold each stretch gently for 20–30 seconds at mild comfort only.',
    ],
  },
  {
    id: 'eye_rest',
    title: '20-20-20 Eye-Rest Exercises',
    defaultMinutes: 2,
    categoryLabel: 'Study Care',
    summary: 'Relieve digital and textbook eye strain after Focus Lock or PDF reading.',
    instructions: [
      'Look at an object at least 20 feet (6 meters) away for 20 seconds.',
      'Blink slowly 10 times, then gently palm-warm your closed eyes for 30 seconds.',
    ],
  },
  {
    id: 'posture_break',
    title: 'Desk Posture Reset Exercises',
    defaultMinutes: 4,
    categoryLabel: 'Study Care',
    summary: 'Stand up from your study desk to realign neck, shoulders, and hips.',
    instructions: [
      'Stand tall, perform 10 gentle chin tucks and open shoulders back comfortably.',
      'Walk around your room for 2 minutes before resuming study.',
    ],
  },
  {
    id: 'relaxation_break',
    title: 'Quiet Relaxation Break',
    defaultMinutes: 5,
    categoryLabel: 'Recovery',
    summary: 'Step away from screens and books for quiet seated stillness and shoulder drop.',
    instructions: [
      'Close notebooks and mute distractions for 5 peaceful minutes.',
      'Relax your jaw, lower shoulders, and sip water calmly.',
    ],
  },
];

export interface VitalDaySummary {
  date: string;
  activeMinutes: number;
  runKm: number;
  walkKm: number;
  yogaMinutes: number;
  breathingMinutes: number;
  otherActivityMinutes: number;
  sleepMinutes: number;
  hydrationMl: number;
  moodAvg: number | null;
  isRestDay: boolean;
  nutritionCount: number;
}

export function getOffsetDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function summarizeVitalDay(vital: VitalProState, date: string): VitalDaySummary {
  const dayRuns = vital.runs.filter((r) => r.date === date);
  const dayYoga = vital.yogaLogs.filter((y) => y.date === date);
  const dayBreath = vital.breathingLogs.filter((b) => b.date === date);
  const dayActs = vital.activityLogs.filter((a) => a.date === date);
  const daySleep = vital.sleepLogs.filter((s) => s.date === date);
  const dayHydration = vital.hydrationLogs.filter((h) => h.date === date);
  const dayJournal = vital.wellnessJournal.filter((j) => j.date === date);
  const dayNutrition = (vital.nutritionLogs || []).filter((n) => n.date === date);

  const runMinutes = Math.round(
    dayRuns.reduce((acc, r) => acc + r.durationSeconds, 0) / 60
  );
  const runKm =
    Math.round(
      dayRuns
        .filter((r) => r.activityMode !== 'walking')
        .reduce((acc, r) => acc + r.distanceKm, 0) * 100
    ) / 100;
  const walkFromRunsKm = dayRuns
    .filter((r) => r.activityMode === 'walking')
    .reduce((acc, r) => acc + r.distanceKm, 0);
  const walkFromActsKm = dayActs
    .filter((a) => a.activityType === 'walking')
    .reduce((acc, a) => acc + (a.distanceKm || 0), 0);
  const walkKm = Math.round((walkFromRunsKm + walkFromActsKm) * 100) / 100;
  const yogaMinutes = dayYoga.reduce((acc, y) => acc + y.durationMinutes, 0);
  const breathingMinutes = Math.round(
    dayBreath.reduce((acc, b) => acc + b.durationSeconds, 0) / 60
  );
  const otherActivityMinutes = dayActs.reduce((acc, a) => acc + a.durationMinutes, 0);
  const activeMinutes = runMinutes + yogaMinutes + otherActivityMinutes;

  const sleepMinutes = daySleep.reduce((acc, s) => acc + s.durationMinutes, 0);
  const hydrationMl = dayHydration.reduce((acc, h) => acc + h.amountMl, 0);
  const moodAvg =
    dayJournal.length > 0
      ? Math.round(
          (dayJournal.reduce((acc, j) => acc + j.moodScore, 0) / dayJournal.length) * 10
        ) / 10
      : null;
  const isRestDay = dayJournal.some((j) => j.isRestDay);

  return {
    date,
    activeMinutes,
    runKm,
    walkKm,
    yogaMinutes,
    breathingMinutes,
    otherActivityMinutes,
    sleepMinutes,
    hydrationMl,
    moodAvg,
    isRestDay,
    nutritionCount: dayNutrition.length,
  };
}

export function buildVitalWindowSeries(
  vital: VitalProState,
  days: number
): VitalDaySummary[] {
  const series: VitalDaySummary[] = [];
  for (let i = days - 1; i >= 0; i--) {
    series.push(summarizeVitalDay(vital, getOffsetDateStr(i)));
  }
  return series;
}

export function computeVitalRecords(vital: VitalProState) {
  const longestRunKm = vital.runs.reduce(
    (max, r) => (r.distanceKm > max ? r.distanceKm : max),
    0
  );
  const fastestRunWithPace = vital.runs
    .filter((r) => r.avgPaceSecPerKm !== null && r.distanceKm >= 0.2)
    .sort((a, b) => (a.avgPaceSecPerKm || 9999) - (b.avgPaceSecPerKm || 9999))[0];
  const longestRunMinutes = vital.runs.reduce((max, r) => {
    const mins = Math.round(r.durationSeconds / 60);
    return mins > max ? mins : max;
  }, 0);

  // Active streak counting backward from today (consecutive days with >= 10 active minutes or rest day logged)
  let activeStreak = 0;
  for (let i = 0; i < 90; i++) {
    const daySum = summarizeVitalDay(vital, getOffsetDateStr(i));
    if (daySum.activeMinutes >= 10 || daySum.breathingMinutes >= 2 || daySum.isRestDay) {
      activeStreak++;
    } else if (i === 0) {
      // Today still open—check if yesterday had activity before breaking
      continue;
    } else {
      break;
    }
  }

  return {
    longestRunKm: Math.round(longestRunKm * 100) / 100,
    bestPaceSecPerKm: fastestRunWithPace?.avgPaceSecPerKm ?? null,
    longestRunMinutes,
    activeStreak,
    totalRuns: vital.runs.length,
    totalYogaSessions: vital.yogaLogs.length,
    totalBreathingSessions: vital.breathingLogs.length,
  };
}

export function buildVitalDateRangeSeries(
  vital: VitalProState,
  startDate: string,
  endDate: string
): VitalDaySummary[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const series: VitalDaySummary[] = [];
  const cursor = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);
  let guard = 0;
  while (cursor <= end && guard < 180) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const day = String(cursor.getDate()).padStart(2, '0');
    series.push(summarizeVitalDay(vital, `${y}-${m}-${day}`));
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return series;
}

export interface VitalAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressLabel: string;
}

export function computeVitalAchievements(db: AppDatabaseState): VitalAchievement[] {
  const vital = db.vitalPro;
  const walkingSessions =
    vital.activityLogs.filter((a) => a.activityType === 'walking').length +
    vital.runs.filter((r) => r.activityMode === 'walking').length;
  const runningSessions = vital.runs.filter((r) => r.activityMode !== 'walking').length;
  const studyBreakLogs = vital.activityLogs.filter((a) =>
    ['eye_rest', 'posture_break', 'relaxation_break'].includes(a.activityType)
  ).length;
  const records = computeVitalRecords(vital);
  const sleepCount = vital.sleepLogs.length;
  const nutritionCount = (vital.nutritionLogs || []).length;
  const totalWellnessLogs =
    vital.runs.length +
    vital.yogaLogs.length +
    vital.breathingLogs.length +
    vital.activityLogs.length +
    vital.sleepLogs.length +
    vital.hydrationLogs.length;

  return [
    {
      id: 'ach_first_walk',
      title: 'First Walking Session',
      description: 'Complete and save your first mindful or brisk walk.',
      unlocked: walkingSessions >= 1,
      progressLabel: `${Math.min(1, walkingSessions)} / 1 session`,
    },
    {
      id: 'ach_first_yoga',
      title: 'First Yoga Session',
      description: 'Finish any guided pose in the Yoga Studio.',
      unlocked: vital.yogaLogs.length >= 1,
      progressLabel: `${Math.min(1, vital.yogaLogs.length)} / 1 session`,
    },
    {
      id: 'ach_first_run',
      title: 'First Running Record',
      description: 'Record a GPS or manual running workout.',
      unlocked: runningSessions >= 1,
      progressLabel: `${Math.min(1, runningSessions)} / 1 run`,
    },
    {
      id: 'ach_study_breaks',
      title: 'Consistent Study Breaks',
      description: 'Log 3 eye-rest, posture, or relaxation breaks between study blocks.',
      unlocked: studyBreakLogs >= 3,
      progressLabel: `${Math.min(3, studyBreakLogs)} / 3 breaks`,
    },
    {
      id: 'ach_seven_active',
      title: 'Seven Active Days',
      description: 'Maintain a 7-day movement, mindfulness, or planned rest-day streak.',
      unlocked: records.activeStreak >= 7,
      progressLabel: `${Math.min(7, records.activeStreak)} / 7 days`,
    },
    {
      id: 'ach_first_report',
      title: 'First Wellness Report',
      description: 'Record at least 5 wellness entries to unlock meaningful weekly trends.',
      unlocked: totalWellnessLogs >= 5,
      progressLabel: `${Math.min(5, totalWellnessLogs)} / 5 entries`,
    },
    {
      id: 'ach_regular_sleep',
      title: 'Regular Sleep Routine',
      description: 'Log your bedtime and wake schedule across 5 nights.',
      unlocked: sleepCount >= 5,
      progressLabel: `${Math.min(5, sleepCount)} / 5 nights`,
    },
    {
      id: 'ach_nutrition_diary',
      title: 'Balanced Meal Logger',
      description: 'Log 3 thoughtful meals in your Nutrition Journal.',
      unlocked: nutritionCount >= 3,
      progressLabel: `${Math.min(3, nutritionCount)} / 3 meals`,
    },
  ];
}

export function isWithinQuietHours(
  quietHoursEnabled: boolean,
  quietStartHHMM: string,
  quietEndHHMM: string,
  nowDate = new Date()
): boolean {
  if (!quietHoursEnabled) return false;
  const [sh, sm] = quietStartHHMM.split(':').map(Number);
  const [eh, em] = quietEndHHMM.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return false;
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (startMins <= endMins) {
    return nowMins >= startMins && nowMins < endMins;
  }
  return nowMins >= startMins || nowMins < endMins;
}

