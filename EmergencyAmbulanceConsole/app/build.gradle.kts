plugins { id("com.android.application") version "9.2.1" }
android {
    namespace = "org.ers.driver"
    compileSdk { version = release(36) { minorApiLevel = 1 } }
    defaultConfig {
        applicationId = "org.ers.driver"
        minSdk = 26
        targetSdk = 36
        versionCode = 5
        versionName = "1.2.0"
    }
    buildTypes {
        debug {
            applicationIdSuffix = ".test"
        }
    }
    val webAssets = tasks.register<Sync>("bundleDriver") {
        from(rootDir) { include("index.html", "driver.js", "driver.css") }
        from("../../EmergencyLogMonitor_Web") { include("streetmap.js", "hyderabad/*.json.gz", "MAPS.md") }
        from("../../EmergencyLogMonitor_Web/node_modules/leaflet/dist") { include("leaflet.js","leaflet.css") }
        from("../../EmergencyLogMonitor_Web/node_modules/leaflet") { include("LICENSE") }
        into(layout.buildDirectory.dir("driver-ui"))
    }
    sourceSets["main"].assets.directories += "build/driver-ui"
    tasks.named("preBuild") { dependsOn(webAssets) }
}
androidComponents.beforeVariants(androidComponents.selector().withBuildType("release")) { it.enable = false }
