import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  Platform,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { uploadToLtx, generateLipSyncVideo } from "./src/api";
import { needsConversion, convertAudioToSupported } from "./src/audioConverter";

// Conditionally import expo-video (not supported on web)
let VideoView: any = null;
let useVideoPlayer: any = null;
if (Platform.OS !== "web") {
  const expoVideo = require("expo-video");
  VideoView = expoVideo.VideoView;
  useVideoPlayer = expoVideo.useVideoPlayer;
}

type AppState = "idle" | "uploading" | "generating" | "done" | "error";

function NativeVideoPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p: any) => {
    p.loop = true;
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={styles.video}
      contentFit="contain"
      nativeControls
    />
  );
}

function WebVideoPlayer({ uri }: { uri: string }) {
  return (
    <View style={styles.video}>
      {/* @ts-ignore - HTML video element for web */}
      <video
        src={uri}
        controls
        autoPlay
        loop
        style={{ width: "100%", height: "100%", borderRadius: 16 }}
      />
    </View>
  );
}

function VideoPlayer({ uri }: { uri: string }) {
  if (Platform.OS === "web") {
    return <WebVideoPlayer uri={uri} />;
  }
  return <NativeVideoPlayer uri={uri} />;
}

export default function App() {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string | null>(null);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [appState, setAppState] = useState<AppState>("idle");
  const [statusText, setStatusText] = useState("");
  const [errorText, setErrorText] = useState("");

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Camera roll access is required to pick a selfie.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [9, 16],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      setVideoUri(null);
      setAppState("idle");
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Camera access is required to take a selfie.");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [9, 16],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      setVideoUri(null);
      setAppState("idle");
    }
  };

  const pickAudio = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: Platform.OS === "web"
          ? ["audio/*", ".mp3", ".m4a", ".aac", ".ogg", ".flac", ".wav", ".webm", ".opus"]
          : [
              "audio/*",
              "audio/mpeg",
              "audio/mp4",
              "audio/x-m4a",
              "audio/aac",
              "audio/ogg",
              "audio/flac",
              "audio/wav",
              "audio/webm",
              "com.apple.m4a-audio",
              "public.mp3",
              "public.audio",
            ],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets[0]) {
        setAudioUri(result.assets[0].uri);
        setAudioName(result.assets[0].name);
        setVideoUri(null);
        setAppState("idle");
      }
    } catch {
      Alert.alert("Error", "Failed to pick audio file.");
    }
  };

  const generate = async () => {
    if (!imageUri || !audioUri) {
      Alert.alert("Missing inputs", "Please select both a selfie and a song.");
      return;
    }

    try {
      setAppState("uploading");
      setErrorText("");

      setStatusText("Uploading selfie...");
      const imageStorageUri = await uploadToLtx(imageUri, "selfie.jpg");

      // Convert audio to a supported codec if needed (e.g., WAV -> opus)
      let finalAudioUri = audioUri;
      let finalAudioName = audioName || "audio.mp3";
      if (needsConversion(finalAudioName)) {
        setStatusText("Converting audio format...");
        const converted = await convertAudioToSupported(audioUri, finalAudioName);
        finalAudioUri = converted.uri;
        finalAudioName = converted.name;
      }

      setStatusText("Uploading audio...");
      const audioStorageUri = await uploadToLtx(finalAudioUri, finalAudioName);

      setAppState("generating");
      setStatusText("Generating lipsync video... This may take 1-3 minutes.");

      const resultUri = await generateLipSyncVideo(
        imageStorageUri,
        audioStorageUri,
        setStatusText
      );

      setVideoUri(resultUri);
      setAppState("done");
      setStatusText("Video ready!");
    } catch (err: any) {
      setAppState("error");
      setErrorText(err.message || "Something went wrong");
      setStatusText("");
    }
  };

  const shareVideo = async () => {
    if (!videoUri) return;
    if (Platform.OS === "web") {
      // On web, open in new tab for download
      window.open(videoUri, "_blank");
      return;
    }
    try {
      await Sharing.shareAsync(videoUri, { mimeType: "video/mp4" });
    } catch {
      Alert.alert("Error", "Could not share video.");
    }
  };

  const reset = () => {
    setImageUri(null);
    setAudioUri(null);
    setAudioName(null);
    setVideoUri(null);
    setAppState("idle");
    setStatusText("");
    setErrorText("");
  };

  const isProcessing = appState === "uploading" || appState === "generating";
  const canGenerate = imageUri && audioUri && !isProcessing;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>LipSync Studio</Text>
        <Text style={styles.subtitle}>Turn your selfie into a music video</Text>

        {/* === VIDEO RESULT === */}
        {videoUri && appState === "done" && (
          <View style={styles.videoSection}>
            <VideoPlayer uri={videoUri} />
            <View style={styles.row}>
              <TouchableOpacity style={styles.btnSecondary} onPress={shareVideo}>
                <Text style={styles.btnSecondaryText}>Share</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSecondary} onPress={reset}>
                <Text style={styles.btnSecondaryText}>New Video</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* === INPUT SECTION === */}
        {appState !== "done" && (
          <>
            {/* Selfie Picker */}
            <Text style={styles.sectionLabel}>1. Pick Your Selfie</Text>
            <View style={styles.card}>
              {imageUri ? (
                <TouchableOpacity onPress={pickImage} disabled={isProcessing}>
                  <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
                  <Text style={styles.tapHint}>Tap to change</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.row}>
                  <TouchableOpacity style={styles.btnOutline} onPress={pickImage}>
                    <Text style={styles.btnOutlineText}>Gallery</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnOutline} onPress={takePhoto}>
                    <Text style={styles.btnOutlineText}>Camera</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Audio Picker */}
            <Text style={styles.sectionLabel}>2. Pick Your Song</Text>
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.btnOutline}
                onPress={pickAudio}
                disabled={isProcessing}
              >
                <Text style={styles.btnOutlineText}>
                  {audioName ? `${audioName}` : "Choose Audio File"}
                </Text>
              </TouchableOpacity>
              {audioName && <Text style={styles.tapHint}>Tap to change</Text>}
            </View>

            {/* Generate Button */}
            <TouchableOpacity
              style={[styles.btnPrimary, !canGenerate && styles.btnDisabled]}
              onPress={generate}
              disabled={!canGenerate}
            >
              {isProcessing ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnPrimaryText}>Generate LipSync Video</Text>
              )}
            </TouchableOpacity>

            {/* Status */}
            {statusText ? <Text style={styles.status}>{statusText}</Text> : null}
            {errorText ? (
              <View>
                <Text style={styles.error}>{errorText}</Text>
                <TouchableOpacity onPress={() => setAppState("idle")}>
                  <Text style={styles.retryText}>Try Again</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        )}

        <Text style={styles.footer}>
          Powered by LTX Video API
          {process.env.EXPO_PUBLIC_GIT_HASH ? ` · ${process.env.EXPO_PUBLIC_GIT_HASH}` : ""}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#0a0a0f",
  },
  scroll: {
    flexGrow: 1,
    padding: 20,
    paddingTop: Platform.OS === "android" ? 50 : 20,
    alignItems: "center",
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 15,
    color: "#888",
    marginBottom: 30,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#aaa",
    alignSelf: "flex-start",
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  card: {
    width: "100%",
    backgroundColor: "#16161f",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#2a2a3a",
  },
  preview: {
    width: 200,
    height: 280,
    borderRadius: 12,
  },
  tapHint: {
    color: "#666",
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
  },
  row: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
    marginTop: 8,
  },
  btnOutline: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#7c3aed",
  },
  btnOutlineText: {
    color: "#a78bfa",
    fontSize: 15,
    fontWeight: "600",
  },
  btnPrimary: {
    width: "100%",
    paddingVertical: 18,
    borderRadius: 14,
    backgroundColor: "#7c3aed",
    alignItems: "center",
    marginTop: 10,
    marginBottom: 8,
  },
  btnDisabled: {
    backgroundColor: "#3a2a5a",
    opacity: 0.6,
  },
  btnPrimaryText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
  btnSecondary: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#7c3aed",
  },
  btnSecondaryText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  status: {
    color: "#a78bfa",
    fontSize: 14,
    marginTop: 12,
    textAlign: "center",
  },
  error: {
    color: "#f87171",
    fontSize: 14,
    marginTop: 12,
    textAlign: "center",
  },
  retryText: {
    color: "#7c3aed",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 8,
  },
  videoSection: {
    width: "100%",
    alignItems: "center",
    marginBottom: 20,
  },
  video: {
    width: "100%",
    aspectRatio: 9 / 16,
    borderRadius: 16,
    backgroundColor: "#000",
    marginBottom: 16,
  },
  footer: {
    color: "#444",
    fontSize: 12,
    marginTop: 30,
    marginBottom: 20,
  },
});
