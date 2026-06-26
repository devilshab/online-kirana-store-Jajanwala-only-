// ================================================================
// 🔥 FIREBASE CONFIG
// ================================================================
const firebaseConfig = {
  apiKey: "AIzaSyBT1dnXd4YVUb3KJ5SDIhF0MBTR8hyTpn8",
  authDomain: "onlineshopjajanwala.firebaseapp.com",
  projectId: "onlineshopjajanwala",
  storageBucket: "onlineshopjajanwala.firebasestorage.app",
  messagingSenderId: "738593325907",
  appId: "1:738593325907:web:b3fbe81c3ea724976417a6",
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

db.enablePersistence().catch(err => console.warn('Persistence error:', err));

console.log('✅ Firebase initialized!');