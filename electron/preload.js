const { contextBridge } = require('electron');
const os = require('os');

// Expose secure desktop helper APIs to the renderer window
contextBridge.exposeInMainWorld('desktopAPI', {
  platform: process.platform,
  getComputerName: () => process.env.COMPUTERNAME || os.hostname(),
  getUserName: () => process.env.USERNAME || (os.userInfo && os.userInfo().username),
});
