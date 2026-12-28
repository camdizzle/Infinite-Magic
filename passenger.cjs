// Startup file for Plesk. Its app server, Passenger, loads this with require(),
// which cannot load the server directly but can load this small CommonJS file.
process.chdir(__dirname); // Keeps the data folder inside the app folder.
import('./server/index.js');
