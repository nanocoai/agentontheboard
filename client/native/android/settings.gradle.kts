// The app's Android plugin (Godot 4.7's v2 plugin form: this AAR, plus the export plugin in
// client/addons/agent_office_android). Built by build.sh; see its header.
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

rootProject.name = "agent-office-android"
include(":plugin")
