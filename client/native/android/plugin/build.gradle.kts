import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "dev.agentontheboard.android"
    compileSdk = 36
    buildToolsVersion = "36.1.0"

    defaultConfig {
        // Health Connect's client library needs Android 8 (API 26); Godot's own minimum is 24.
        minSdk = 26
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

// Pinned. The AAR carries none of these: the export plugin (client/addons/agent_office_android/export_plugin.gd)
// names the same coordinates for the app's Gradle build, and build.sh checks that the two lists agree.
// All Apache-2.0; Godot's library is MIT and comes with the app (compileOnly here). JUnit (EPL-1.0) is for the
// unit tests only and never ships. What they bring with them is in client/licenses/android.txt.
// connect-client 1.1.0 is Health Connect's stable release; it needs the Android Gradle plugin 8.9.1 or later.
dependencies {
    compileOnly("org.godotengine:godot:4.7.2.stable")
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.activity:activity:1.8.1")   // the photo picker; Godot's template has it too (fragment 1.8.6)
    implementation("androidx.browser:browser:1.8.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3")
    testImplementation("junit:junit:4.13.2")
}

// Every library and its own dependencies are locked to the versions in gradle.lockfile: a build that resolves any
// other version fails. After changing a version: client/native/android/build.sh --write-locks
dependencyLocking {
    lockAllConfigurations()
    lockMode.set(LockMode.STRICT)   // a configuration without its locked versions fails too
}
