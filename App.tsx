import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { pick } from '@react-native-documents/picker';
import { CloudUploader } from 'react-native-nitro-cloud-uploader';
import type { UploadProgressEvent } from 'react-native-nitro-cloud-uploader';
import RNFS from 'react-native-fs';

// Gautham's backend endpoints
const BASE_URL = 'https://express-d1-app.gauthamvijay.workers.dev';
const CREATE_UPLOAD_URL = `${BASE_URL}/create-and-start-upload`;
const COMPLETE_UPLOAD_URL = `${BASE_URL}/complete-upload`;
const ABORT_UPLOAD_URL = `${BASE_URL}/abort-upload`;

export default function App() {
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Ready to test Android implementation 🚀');
  const [isUploading, setIsUploading] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [bytesUploaded, setBytesUploaded] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [hasNotificationPermission, setHasNotificationPermission] = useState(false);

  // Request notification permission on Android 13+
  useEffect(() => {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      requestNotificationPermission();
    }
  }, []);

  const requestNotificationPermission = async () => {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      setHasNotificationPermission(granted === PermissionsAndroid.RESULTS.GRANTED);
      if (granted === PermissionsAndroid.RESULTS.GRANTED) {
        addLog('✅ Notification permission granted');
      } else {
        addLog('⚠️ Notification permission denied - notifications will not show');
      }
    } catch (error) {
      console.error('Failed to request permission:', error);
    }
  };

  const addLog = (message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setEventLog(prev => [`[${timestamp}] ${message}`, ...prev].slice(0, 50));
    console.log(`📝 ${message}`);
  };

  // Setup event listeners
  useEffect(() => {
    const handleEvent = (event: UploadProgressEvent) => {
      addLog(`📡 Event: ${event.type}`);
      
      switch (event.type) {
        case 'upload-started':
          setStatus('Started ✅');
          setIsUploading(true);
          setIsPaused(false);
          break;

        case 'upload-progress':
          if (event.progress !== undefined) {
            setProgress(event.progress);
            setStatus(`Uploading: ${(event.progress * 100).toFixed(1)}%`);
          }
          if (event.bytesUploaded !== undefined) {
            setBytesUploaded(event.bytesUploaded);
          }
          if (event.totalBytes !== undefined) {
            setTotalBytes(event.totalBytes);
          }
          break;

        case 'upload-paused':
          setStatus('Paused ⏸️');
          setIsPaused(true);
          break;

        case 'upload-resumed':
          setStatus('Resumed ▶️');
          setIsPaused(false);
          break;

        case 'upload-completed':
          setStatus('✅ Completed Successfully!');
          setProgress(1);
          setIsUploading(false);
          setIsPaused(false);
          addLog('🎉 Upload completed! ETags collected.');
          break;

        case 'upload-failed':
          setStatus(`❌ Failed: ${event.errorMessage || 'Unknown error'}`);
          setIsUploading(false);
          setIsPaused(false);
          addLog(`❌ Error: ${event.errorMessage}`);
          break;

        case 'upload-cancelled':
          setStatus('Cancelled 🛑');
          setIsUploading(false);
          setIsPaused(false);
          break;

        case 'chunk-completed':
          addLog(`✅ Chunk ${event.chunkIndex} completed`);
          break;

        case 'chunk-failed':
          addLog(`❌ Chunk ${event.chunkIndex} failed: ${event.errorMessage}`);
          break;

        case 'network-lost':
          setStatus('⚠️ Network lost - paused');
          addLog('📡 Network connection lost');
          break;

        case 'network-restored':
          setStatus('📡 Network restored - resuming');
          addLog('📡 Network connection restored');
          break;
      }
    };

    try {
      CloudUploader.addListener('all', handleEvent);
      addLog('✅ Event listeners registered');
    } catch (error) {
      addLog(`❌ Failed to add listener: ${error}`);
    }

    return () => {
      try {
        CloudUploader.removeListener('all');
      } catch (error) {
        console.error('Failed to remove listener:', error);
      }
    };
  }, []);

  async function normalizeAndroidFilePath(uri: string) {
    if (uri.startsWith('content://')) {
      try {
        const dest = `${RNFS.CachesDirectoryPath}/${Date.now()}.tmp`;
        await RNFS.copyFile(uri, dest);
        addLog(`📁 File copied to: ${dest}`);
        return dest;
      } catch (e) {
        addLog(`❌ Failed to copy content:// file: ${e}`);
        throw e;
      }
    }
    return uri.replace('file://', '');
  }

  const startUpload = async () => {
    let createData: any = null;

    try {
      setStatus('Picking file...');
      addLog('📂 Opening file picker...');

      const files = await pick();
      const file = files[0];

      if (!file) {
        setStatus('No file selected');
        return;
      }

      addLog(`✅ File selected: ${file.name} (${formatBytes(file.size || 0)})`);

      let filePath: string;

      if (Platform.OS === 'android') {
        filePath = await normalizeAndroidFilePath(file.uri);
      } else {
        filePath = decodeURIComponent(file.uri.replace('file://', ''));
      }

      const fileSize = file.size ?? 0;
      const newUploadId = Math.random().toString();

      addLog(`📊 File size: ${formatBytes(fileSize)}`);
      addLog(`🆔 Upload ID: ${newUploadId}`);

      setUploadId(newUploadId);
      setStatus('Creating multipart upload...');

      // Create multipart upload with Gautham's backend
      addLog(`🌐 Calling: ${CREATE_UPLOAD_URL}`);
      const createResponse = await fetch(CREATE_UPLOAD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadId: newUploadId,
          fileSize,
          chunkSize: 6 * 1024 * 1024, // 6MB chunks (>5MB S3 requirement)
        }),
      });

      if (!createResponse.ok) {
        const errorText = await createResponse.text();
        throw new Error(`Backend error: ${errorText}`);
      }

      createData = await createResponse.json();
      const { s3UploadId, parts } = createData;

      addLog(`✅ Multipart created: ${s3UploadId}`);
      addLog(`📦 Parts to upload: ${parts.length}`);

      // Extract URLs
      const uploadUrls = parts.map((p: any) => p.url);

      setStatus('Starting upload...');
      addLog(`🚀 Starting upload with ${uploadUrls.length} chunks...`);

      // Start upload with native module
      const result = await CloudUploader.startUpload(
        newUploadId,
        filePath,
        uploadUrls,
        3, // Upload 3 chunks in parallel
        true // Show notification
      );

      if (!result.success) {
        throw new Error('Upload failed - no success flag');
      }

      addLog(`✅ All chunks uploaded! ETags: ${result.etags.length}`);
      addLog(`📋 ETags: ${result.etags.slice(0, 3).join(', ')}...`);

      setStatus('Completing upload...');

      // Complete multipart upload
      addLog(`🌐 Completing upload: ${COMPLETE_UPLOAD_URL}`);
      const completeResponse = await fetch(COMPLETE_UPLOAD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadId: newUploadId,
          s3UploadId,
          parts: result.etags.map((etag, index) => ({
            partNumber: index + 1,
            etag: etag,
          })),
        }),
      });

      if (!completeResponse.ok) {
        const errorText = await completeResponse.text();
        throw new Error(`Failed to complete upload: ${errorText}`);
      }

      const completeData = await completeResponse.json();
      addLog(`🎉 Upload completed successfully!`);
      addLog(`📍 Location: ${completeData.location || 'N/A'}`);

      Alert.alert(
        '✅ Success!',
        `File uploaded successfully!\n\nSize: ${formatBytes(fileSize)}\nChunks: ${parts.length}\nETags: ${result.etags.length}`,
        [{ text: 'Great!' }]
      );
    } catch (error) {
      console.error('❌ Upload error:', error);
      addLog(`❌ Upload error: ${error}`);

      // Abort on backend
      if (createData?.s3UploadId) {
        try {
          addLog(`🚫 Aborting upload on backend...`);
          await fetch(ABORT_UPLOAD_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uploadId: uploadId,
              s3UploadId: createData.s3UploadId,
            }),
          });
          addLog(`✅ Upload aborted on backend`);
        } catch (abortError) {
          console.error('Failed to abort:', abortError);
          addLog(`⚠️ Failed to abort: ${abortError}`);
        }
      }

      Alert.alert(
        '❌ Error',
        error instanceof Error ? error.message : 'Upload failed',
        [{ text: 'OK' }]
      );
    }
  };

  const pause = async () => {
    if (!uploadId) return;
    try {
      addLog('⏸️ Pausing upload...');
      await CloudUploader.pauseUpload(uploadId);
    } catch (error) {
      addLog(`❌ Failed to pause: ${error}`);
    }
  };

  const resume = async () => {
    if (!uploadId) return;
    try {
      addLog('▶️ Resuming upload...');
      await CloudUploader.resumeUpload(uploadId);
    } catch (error) {
      addLog(`❌ Failed to resume: ${error}`);
    }
  };

  const cancel = async () => {
    if (!uploadId) return;
    try {
      addLog('🛑 Cancelling upload...');
      await CloudUploader.cancelUpload(uploadId);
      setUploadId(null);
      setProgress(0);
    } catch (error) {
      addLog(`❌ Failed to cancel: ${error}`);
    }
  };

  const clearLogs = () => {
    setEventLog([]);
    addLog('🧹 Logs cleared');
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <Text style={styles.title}>🚀 Android Upload Test</Text>
        <Text style={styles.subtitle}>Testing Nitro Cloud Uploader</Text>

        {/* Permission Status */}
        {Platform.OS === 'android' && Platform.Version >= 33 && (
          <View style={[styles.card, styles.permissionCard]}>
            <Text style={styles.label}>
              Notification Permission: {hasNotificationPermission ? '✅' : '❌'}
            </Text>
          </View>
        )}

        {/* Status Card */}
        <View style={styles.card}>
          <Text style={styles.label}>Status</Text>
          <Text style={styles.status}>{status}</Text>
          
          <Text style={styles.label}>Progress</Text>
          <Text style={styles.progress}>{(progress * 100).toFixed(1)}%</Text>
          
          {totalBytes > 0 && (
            <>
              <Text style={styles.label}>Data Transfer</Text>
              <Text style={styles.bytes}>
                {formatBytes(bytesUploaded)} / {formatBytes(totalBytes)}
              </Text>
            </>
          )}

          {/* Progress bar */}
          <View style={styles.progressBarContainer}>
            <View style={[styles.progressBar, { width: `${progress * 100}%` }]} />
          </View>
        </View>

        {/* Controls */}
        <View style={styles.controls}>
          <TouchableOpacity
            style={[styles.button, styles.primaryButton, isUploading && styles.disabledButton]}
            onPress={startUpload}
            disabled={isUploading}>
            <Text style={styles.buttonText}>📁 Pick & Upload</Text>
          </TouchableOpacity>

          {isUploading && !isPaused && (
            <TouchableOpacity
              style={[styles.button, styles.warningButton]}
              onPress={pause}>
              <Text style={styles.buttonText}>⏸️ Pause</Text>
            </TouchableOpacity>
          )}

          {isUploading && isPaused && (
            <TouchableOpacity
              style={[styles.button, styles.successButton]}
              onPress={resume}>
              <Text style={styles.buttonText}>▶️ Resume</Text>
            </TouchableOpacity>
          )}

          {isUploading && (
            <TouchableOpacity
              style={[styles.button, styles.dangerButton]}
              onPress={cancel}>
              <Text style={styles.buttonText}>⏹️ Cancel</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Event Log */}
        <View style={styles.logCard}>
          <View style={styles.logHeader}>
            <Text style={styles.logTitle}>📋 Event Log</Text>
            <TouchableOpacity onPress={clearLogs}>
              <Text style={styles.clearButton}>Clear</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.logScroll}>
            {eventLog.map((log, index) => (
              <Text key={index} style={styles.logText}>
                {log}
              </Text>
            ))}
            {eventLog.length === 0 && (
              <Text style={styles.logText}>No events yet...</Text>
            )}
          </ScrollView>
        </View>

        {/* Test Instructions */}
        <View style={styles.instructions}>
          <Text style={styles.instructionTitle}>🧪 Test Scenarios:</Text>
          <Text style={styles.instructionText}>1. Basic upload - pick file & wait for completion</Text>
          <Text style={styles.instructionText}>2. Background test - minimize app during upload</Text>
          <Text style={styles.instructionText}>3. Pause/Resume - test controls</Text>
          <Text style={styles.instructionText}>4. Network test - enable airplane mode</Text>
          <Text style={styles.instructionText}>5. Check notification shows progress</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingTop: 50,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  permissionCard: {
    backgroundColor: '#f0f9ff',
  },
  label: {
    fontSize: 12,
    color: '#666',
    marginTop: 8,
    marginBottom: 4,
  },
  status: {
    fontSize: 16,
    color: '#333',
    marginBottom: 8,
  },
  progress: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 4,
  },
  bytes: {
    fontSize: 14,
    color: '#666',
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 12,
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#4CAF50',
  },
  controls: {
    gap: 12,
    marginBottom: 16,
  },
  button: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryButton: {
    backgroundColor: '#2196F3',
  },
  successButton: {
    backgroundColor: '#4CAF50',
  },
  warningButton: {
    backgroundColor: '#FF9800',
  },
  dangerButton: {
    backgroundColor: '#f44336',
  },
  disabledButton: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  logCard: {
    backgroundColor: '#1e1e1e',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    maxHeight: 300,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  logTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#fff',
  },
  clearButton: {
    color: '#2196F3',
    fontSize: 12,
  },
  logScroll: {
    maxHeight: 250,
  },
  logText: {
    fontSize: 11,
    color: '#00ff00',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginBottom: 2,
  },
  instructions: {
    backgroundColor: '#fff3cd',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  instructionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#856404',
    marginBottom: 8,
  },
  instructionText: {
    fontSize: 12,
    color: '#856404',
    marginBottom: 4,
  },
});
