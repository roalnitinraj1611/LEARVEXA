pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "VYRONIQ"
include(":app")
include(":core:designsystem")
include(":core:database")
include(":core:common")
include(":feature:dashboard")
include(":feature:focus")
include(":feature:alarm")
include(":feature:pdf")
include(":feature:timetable")
include(":feature:attendance")
include(":feature:calculator")
include(":feature:analytics")
include(":feature:settings")
include(":feature:jobutility")

