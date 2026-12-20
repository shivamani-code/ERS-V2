plugins {
    alias(libs.plugins.android.application)
}

android {
    namespace = "com.example.myapplication"
    compileSdk {
        version = release(36) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        applicationId = "com.example.myapplication2"
        minSdk = 29
        targetSdk = 36
        versionCode = 6
        versionName = "1.1.6"
    }

    buildTypes {
        create("cloud") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".startupcheck"
            versionNameSuffix = "-gateway-cloud"
            matchingFallbacks += "debug"
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

androidComponents.beforeVariants { variant ->
    variant.enable = variant.buildType == "cloud"
}

dependencies {
    implementation(platform(libs.firebase.bom))
    implementation("com.google.firebase:firebase-auth")
    implementation("androidx.work:work-runtime:2.11.2")
    implementation(libs.firebase.firestore)
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.constraintlayout)
    implementation(libs.androidx.core.ktx)
    implementation(libs.material)
}
