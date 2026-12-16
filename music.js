// Christmas Game Night — music player
// Drop this file next to your game page and add:
//   <script src="music.js"></script>
//
// Then call it whenever the backdrop changes:
//   GameMusic.playBackdrop(1);   // opening / player selection (10:00)
//   GameMusic.playBackdrop(2);   // Santa Says, and Wrap a Teammate
//   GameMusic.playBackdrop(3);   // Christmas Rock Paper Scissors, and Team Tic Tac Toe
//   GameMusic.playBackdrop(4);   // Match the Cup, and Cup Hands
//   GameMusic.playBackdrop(5);   // Candy Cane Sniper
//   GameMusic.playBackdrop(6);   // Ping Pong Roll
//   GameMusic.playBackdrop(7);   // Grab the Mic
//   GameMusic.playBackdrop(8);   // scoreboard / between matches
//   GameMusic.playBackdrop(9);   // final winner — suspense, then celebration
//                                // around 0:38, so time the winner reveal to that
//
//   GameMusic.playIntermission(); // the 5-second holiday break music
//   GameMusic.stop();
//   GameMusic.toggleMute();       // wire this to a mute button
//   GameMusic.setVolume(0.6);     // 0 to 1
//
// Tracks live in assets/music/ in the christmas-game-night repo.
// If your page is in a subfolder, change MUSIC_PATH below (e.g. "../assets/music/").
//
// Browsers block music until the player clicks/taps/presses a key, so if you
// call playBackdrop() before that, it waits and starts on the first click.
//
// Credit (required by the license — put it on a credits screen or footer):
// Music: Kevin MacLeod (incompetech.com), licensed under CC BY 4.0

(function () {
  "use strict";

  var MUSIC_PATH = "assets/music/";
  var FADE_MS = 800;

  var current = null;      // the Audio element playing now
  var currentName = null;  // e.g. "backdrop-03"
  var volume = 0.8;
  var muted = false;
  var unlocked = false;    // has the player interacted yet?
  var pending = null;      // track waiting for that first interaction
  var fadeTimer = null;

  function trackFile(name) {
    return MUSIC_PATH + name + ".mp3";
  }

  function fadeTo(audio, target, done) {
    if (fadeTimer) clearInterval(fadeTimer);
    var start = audio.volume;
    var steps = Math.max(1, Math.round(FADE_MS / 40));
    var step = 0;
    fadeTimer = setInterval(function () {
      step += 1;
      audio.volume = Math.min(1, Math.max(0, start + (target - start) * (step / steps)));
      if (step >= steps) {
        clearInterval(fadeTimer);
        fadeTimer = null;
        if (done) done();
      }
    }, 40);
  }

  function start(name, loop) {
    if (currentName === name && current && !current.paused) return; // already playing

    var next = new Audio(trackFile(name));
    next.loop = loop;
    next.preload = "auto";
    next.volume = 0;
    next.muted = muted;

    var old = current;
    current = next;
    currentName = name;

    var promise = next.play();
    if (promise && promise.catch) {
      promise.catch(function () {
        // Autoplay was blocked — retry on the first click/tap/keypress.
        pending = { name: name, loop: loop };
        if (current === next) { current = null; currentName = null; }
      });
    }
    fadeTo(next, volume, null);
    if (old) {
      var oldVolume = old.volume;
      var fadeOut = setInterval(function () {
        oldVolume -= 0.08;
        if (oldVolume <= 0) {
          clearInterval(fadeOut);
          old.pause();
          old.src = "";
        } else {
          old.volume = oldVolume;
        }
      }, 40);
    }
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    if (pending) {
      var p = pending;
      pending = null;
      start(p.name, p.loop);
    }
  }
  document.addEventListener("pointerdown", unlock);
  document.addEventListener("keydown", unlock);

  window.GameMusic = {
    playBackdrop: function (number) {
      var n = Math.min(9, Math.max(1, Math.round(number)));
      start("backdrop-0" + n, true);
    },
    playIntermission: function () {
      start("intermission-5-seconds", false);
    },
    stop: function () {
      pending = null;
      if (!current) return;
      var old = current;
      current = null;
      currentName = null;
      fadeTo(old, 0, function () { old.pause(); old.src = ""; });
    },
    toggleMute: function () {
      muted = !muted;
      if (current) current.muted = muted;
      return muted;
    },
    setVolume: function (value) {
      volume = Math.min(1, Math.max(0, value));
      if (current) current.volume = volume;
    },
    nowPlaying: function () {
      return currentName;
    }
  };
})();
