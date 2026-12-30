// The only file you edit for your own setup. Follow docs/SETUP.md.
// While firebase.apiKey is empty the app runs in demo mode, with sample data kept on the device.
// These values are not secrets: firestore.rules is what protects the data.
export const VERSION = '1.7.1';
export const CONFIG = {
  firebase: {
	  apiKey: "AIzaSyAiijHwx9mVisN5Rn7nXgmz6Ln4gyUA-0M",
	  authDomain: "splitcontri.firebaseapp.com",
	  projectId: "splitcontri",
	  appId: "1:767352946609:web:e5042f54bbf6613a640790",  
  },
  googleWebClientId: '767352946609-toh4gs8a9h6fiaqtd6kcd12n05rr31it.apps.googleusercontent.com',   // ends in .apps.googleusercontent.com; used by the Android app's Google sign-in
  driveScriptUrl: 'https://script.google.com/macros/s/AKfycbyTIqu40CA8_P3ka5w6vAcSI3jXpOiljM7RV32ZtEV3Kz_wVWjkvTsMRq6s3ir4Aooi/exec',      // Helper script address (account deletion, older photos), ends in /exec
  webUrl: 'https://splitcontri.com/',              // where the website is published, e.g. https://name.github.io/repo/  (used in invite links)
  contactEmail: 'chanchal.sakarde.email@gmail.com',        // public support address for the privacy page; not a personal one
  coffee: {                // "Buy me a coffee" under Account. Shown once upi is filled in
    upi: '',               // the UPI ID that receives it, like name@bank. Everyone can see it
    name: 'woodyouloveit', // name shown in the payer's UPI app
    amounts: [50, 100, 200],
    link: '',              // for people outside India, e.g. a Buy Me a Coffee or Ko-fi page. Website only, never in the Android app
    inApp: false,          // true = also in the Android app, UPI only
  },
  playUrl: '',             // the app's Google Play link once it is public; turns on "Rate SplitContri" and "Get the Android app"
  ads: false,              // 'own' shows a small card for the promo below on the home page, marked "Ad". Google's ads need more work first, see docs/ADS-PREMIUM.md
  premium: {               // keep off until people can buy it, see docs/ADS-PREMIUM.md
    on: false,
    actions: ['csv', 'print', 'reppic'],
    list: ['Reports as PDF, picture and spreadsheet', 'No ads'],
  },
  promo: {                 // shown at the bottom of report pictures; empty url = not shown
    name: 'Wood You Love It !',
    line: 'Android Apps, Creative Laser-cut, wooden puzzles, crafts and String Art',
    url: 'https://www.wooduloveit.com',
  },
};
