plugins {
    alias(libs.plugins.android.application)

}

val testBackend = providers.gradleProperty("ERS_TEST_BUILD").orNull == "true"
fun quoted(value: String) = "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
val ersSettings = mapOf(
    "ERS_PROJECT" to "demo-ers",
    "ERS_API_URL" to "http://127.0.0.1:3000",
    "ERS_AUTH_HOST" to "127.0.0.1",
    "ERS_FIREBASE_APP_ID" to "1:1234567890:android:0000000000000000000000",
    "ERS_FIREBASE_API_KEY" to "demo-ers-key"
)

android {
    buildFeatures { buildConfig = true }
    sourceSets.named("main") {
        kotlin.directories += "../../AndroidShared/src/main/java"
    }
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
        for (key in ersSettings.keys) {
            buildConfigField("String", key, quoted(providers.gradleProperty(key).orNull.orEmpty()))
        }
        buildConfigField("boolean", "ERS_TEST_BUILD", "false")
        versionCode = 5
        versionName = "1.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        debug {
            if (testBackend) {
                ersSettings.forEach { (key, value) -> buildConfigField("String", key, quoted(value)) }
                buildConfigField("boolean", "ERS_TEST_BUILD", "true")
            }
        }
        create("gatewayTest") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".startupcheck"
            versionNameSuffix = "-gateway-test"
            matchingFallbacks += "debug"
            ersSettings.forEach { (key, value) -> buildConfigField("String", key, quoted(value)) }
            buildConfigField("String", "ERS_FIREBASE_APP_ID", quoted("1:1234567890:android:0000000000000000000002"))
            buildConfigField("boolean", "ERS_TEST_BUILD", "true")
        }
        create("cloud") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".startupcheck"
            versionNameSuffix = "-gateway-cloud"
            matchingFallbacks += "debug"
            buildConfigField("boolean", "ERS_TEST_BUILD", "false")
        }
        release {
            optimization {
                enable = false
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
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
    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
}
