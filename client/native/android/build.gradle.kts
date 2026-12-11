// The toolchain of the Godot 4.7.2 Android build template (client/android/build/config.gradle after
// --install-android-build-template), so the app's Gradle build and this one share it: Kotlin 2.1.21 and Gradle
// 8.11.1. The Android Gradle plugin is 8.9.1, the first that takes Health Connect's stable client (1.1.0); the
// template has 8.6.1, and the export plugin raises it to this one in each Android export (export_plugin.gd).
plugins {
    id("com.android.library") version "8.9.1" apply false
    id("org.jetbrains.kotlin.android") version "2.1.21" apply false
}

// The build's own tools (these plugins and what they bring) are locked too: buildscript-gradle.lockfile.
buildscript {
    configurations.classpath {
        resolutionStrategy.activateDependencyLocking()
    }
}
