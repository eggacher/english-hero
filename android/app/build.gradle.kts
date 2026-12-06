import java.util.Properties

plugins {
    id("com.android.application")
}

// release 签名：口令放在 android/keystore.properties（不入库），由 scripts/build-apk.sh 生成
val ksPropsFile = rootProject.file("keystore.properties")

android {
    namespace = "com.englishhero.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.englishhero.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 3
        versionName = "1.2"
    }

    // 网页资源走默认的 src/main/assets，由 scripts/sync-web.sh 复制进来

    if (ksPropsFile.exists()) {
        val props = Properties().apply { ksPropsFile.inputStream().use { stream -> load(stream) } }
        signingConfigs.create("release") {
            storeFile = file(props.getProperty("storeFile"))
            storePassword = props.getProperty("storePassword")
            keyAlias = props.getProperty("keyAlias")
            keyPassword = props.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
}
