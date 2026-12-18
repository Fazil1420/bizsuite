// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyD7n-T7IFYApoEUalt79EJPpcZdhMB96KQ",
  authDomain: "bizsuite-3623f.firebaseapp.com",
  projectId: "bizsuite-3623f",
  storageBucket: "bizsuite-3623f.firebasestorage.app",
  messagingSenderId: "720940329575",
  appId: "1:720940329575:web:f82fae53bf81a278a7c2c2",
  measurementId: "G-QZSG5DY4BM"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();