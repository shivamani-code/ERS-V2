plugins { id("com.android.application") version "9.2.1" }
android {
    namespace = "org.ers.driver"
    compileSdk { version = release(36) { minorApiLevel = 1 } }
    defaultConfig {
        applicationId = "org.ers.driver"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.0.3"
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug {
            applicationIdSuffix = ".test"
            buildConfigField("int","DISPATCH_PORT","4320")
        }
        create("practice") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".practice"
            versionNameSuffix = "-practice"
            buildConfigField("int","DISPATCH_PORT","16320")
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
