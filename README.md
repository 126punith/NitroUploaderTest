# Nitro Cloud Uploader - Android Test App

This is a test application for verifying the Android Kotlin implementation of `react-native-nitro-cloud-uploader`.

## 🎯 Purpose

Test the complete Android implementation before submitting PR to Gautham Vijayan's repository.

## 🚀 Quick Start

1. **Start Metro**:
   ```bash
   npx react-native start
   ```

2. **Run on Android**:
   ```bash
   npx react-native run-android
```


## 📋 Test Checklist

- [ ] Basic upload works
- [ ] Background upload (minimize app)
- [ ] Pause/Resume controls
- [ ] Cancel functionality
- [ ] Network drop/restore handling
- [ ] Notifications show and update
- [ ] Multiple sequential uploads
- [ ] Large file uploads (50MB+)

## 🔗 Backend

Using Gautham's test backend:
- **URL**: `https://express-d1-app.gauthamvijay.workers.dev`
- **Endpoints**: `/create-and-start-upload`, `/complete-upload`, `/abort-upload`

## 📱 Features Tested

✅ Android API 24+ support
✅ Foreground service for background uploads
✅ Progress notifications
✅ Network monitoring
✅ Event system
✅ Pause/Resume/Cancel
✅ Parallel chunk uploads (3 concurrent)
✅ ETag collection

