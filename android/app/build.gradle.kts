import org.gradle.api.file.FileSystemOperations
import javax.inject.Inject

plugins {
    id("com.android.application")
}

/**
 * Copiază aplicația web (public/index.html + fișiere auxiliare) în assets la fiecare build.
 * NU copia index.html manual în src/main/assets — sursa de adevăr este ../public/.
 */
abstract class CopyLiberWebTask : DefaultTask() {
    @get:InputFiles
    abstract val webFiles: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    /** Doar pentru mesajul de eroare (calea directorului sursă). */
    @get:Internal
    abstract val sourceDescription: Property<String>

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun run() {
        val html = webFiles.files.firstOrNull { it.name == "index.html" }
            ?: throw GradleException(
                "LIBER: lipsește public/index.html (căutat în ${sourceDescription.getOrElse("../public")}). " +
                    "Aplicația HTML single-file trebuie să existe lângă directorul android/ — " +
                    "ea este copiată automat în assets la build; nu o copia manual."
            )
        logger.lifecycle("LIBER: împachetez ${html.absolutePath} (+${webFiles.files.size - 1} fișiere auxiliare)")
        fs.delete { delete(outputDir) }
        fs.copy {
            from(webFiles)
            into(outputDir)
        }
    }
}

val liberServer: String = (findProperty("liberServer") as String?)?.takeIf { it.isNotBlank() } ?: "https://liber.fediverse.ro"
val liberVersionCode: Int = (findProperty("liberVersionCode") as String?)?.toIntOrNull() ?: 1
val liberVersionName: String = (findProperty("liberVersionName") as String?)?.takeIf { it.isNotBlank() } ?: "1.0.0"

// Keystore de release (opțional) — din variabile de mediu, setate de GitHub Actions din secrets.
val keystoreFile: File? = System.getenv("LIBER_KEYSTORE")
    ?.takeIf { it.isNotBlank() }
    ?.let { file(it) }
    ?.takeIf { it.isFile }

android {
    namespace = "ro.chiuta.liber"
    compileSdk = 36

    defaultConfig {
        applicationId = "ro.chiuta.liber"
        minSdk = 26
        targetSdk = 35
        versionCode = liberVersionCode
        versionName = liberVersionName
        buildConfigField("String", "DEFAULT_SERVER", "\"$liberServer\"")
    }

    signingConfigs {
        if (keystoreFile != null) {
            create("release") {
                storeFile = keystoreFile
                storePassword = System.getenv("LIBER_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("LIBER_KEY_ALIAS")
                keyPassword = System.getenv("LIBER_KEY_PASSWORD")
                enableV1Signing = true
                enableV2Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Fără keystore în mediu, release-ul se semnează cu cheia de debug (instalabil, dar nu publicabil).
            signingConfig = if (keystoreFile != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
        debug {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    androidResources {
        // Generează automat localeConfig din resurse (values-ro, values-fr, …) pentru „Limbă per aplicație” (Android 13+).
        generateLocaleConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        // Aplicația nu se distribuie prin Play; targetSdk 35 este alegerea proiectului.
        disable += setOf("ExpiredTargetSdkVersion", "ExpiringTargetSdkVersion", "OldTargetApi")
        abortOnError = false
        checkReleaseBuilds = false
    }
}

androidComponents {
    onVariants { variant ->
        val taskName = "copyLiberWeb" + variant.name.replaceFirstChar { it.uppercase() }
        val webDir = rootProject.layout.projectDirectory.dir("../public")
        val copyTask = tasks.register<CopyLiberWebTask>(taskName) {
            sourceDescription.set(webDir.asFile.absolutePath)
            webFiles.from(
                fileTree(webDir) {
                    include("index.html", "nostr.js", "orase.json", "manifest.webmanifest", "sw.js", "version.json", "*.png", "*.svg", "*.ico", "*.webp")
                }
            )
        }
        variant.sources.assets?.addGeneratedSourceDirectory(copyTask, CopyLiberWebTask::outputDir)
    }
}

// Fără biblioteci: WebView, LocationManager, Notification, HttpURLConnection și org.json sunt din platformă.
// Kotlin stdlib este adăugată automat de AGP (Kotlin built-in).
dependencies {
}
