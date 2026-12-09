// ห่อ app.json เพื่อชี้ google-services.json (Firebase/FCM ของ Android)
// บน EAS: ไฟล์มาจากตัวแปรแบบไฟล์ GOOGLE_SERVICES_JSON · ในเครื่อง: ./google-services.json (gitignored)
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
  },
});
