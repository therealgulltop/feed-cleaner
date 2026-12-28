// ==UserScript==
// @name         __NAME__
// @version      __VER__
// @namespace    __REPO__
// @description  Puts the social back in social media: hides ads, suggestions and posts from strangers in your Facebook and LinkedIn feeds, on a phone or a computer.
// @updateURL    __FILE__
// @downloadURL  __FILE__
// @match        https://www.facebook.com/*
// @match        https://m.facebook.com/*
// @match        https://www.linkedin.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM.getValue
// @grant        GM.setValue
// @connect      raw.githubusercontent.com
// @connect      www.facebook.com
__CONNECT__
// ==/UserScript==
// One script for Facebook (phone and computer layouts) and LinkedIn.  It only changes what's on your screen.
// Tap the logo in the bottom corner for settings, and the percentage beside it for what's been hidden.
(async () => {
  const root = document.documentElement;
  if (root.dataset.feedCleaner) return; // another copy of this script is already running
  if (root.dataset.fbmcRunning || root.dataset.fbcdRunning || root.dataset.licRunning) return; // an older FB Cleaner / LI Cleaner is cleaning this page
  root.dataset.feedCleaner = '__VER__';
