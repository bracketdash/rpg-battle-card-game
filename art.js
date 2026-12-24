/* RPG Battle Card Game: the drawings. A portrait for each hero and the small icons on the cards. */
(function (root) {
  "use strict";

  const eyes = (color = "#2a2320", y = 33) => `<circle cx="27" cy="${y}" r="1.9" fill="${color}"/><circle cx="37" cy="${y}" r="1.9" fill="${color}"/>`;
  const brows = (color, d = 1.4) => `<path d="M23.5 ${28.5 - d}L29.5 28.5M40.5 ${28.5 - d}L34.5 28.5" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
  const head = (skin) => `<path d="M28 42h8v8h-8z" fill="${skin}"/><path d="M28 43.5q4 3 8 0v3q-4 2.5-8 0z" fill="#000" opacity=".14"/><path d="M21.5 27.5a10.5 11 0 0 1 21 0v6a10.5 11.5 0 0 1-21 0z" fill="${skin}"/>`;
  const body = (color, trim) => `<path d="M8 66c0-12 9-17 24-17s24 5 24 17z" fill="${color}"/>${trim ? `<path d="M24 49.5l8 8 8-8" fill="none" stroke="${trim}" stroke-width="2.5"/>` : ""}`;

  const FACES = {
    vex: body("#3b2f4d", "#8d76ad") + head("#d9a98a") + `<path d="M16 50c-3-28 6-39 16-39s19 11 16 39l-7-3c4-10 3-23-9-23s-13 13-9 23z" fill="#54406f"/><path d="M22 36q10 4 20 0v4a10 9 0 0 1-20 0z" fill="#2b2238"/>` + eyes("#2b2238", 32) + brows("#4a3428"),
    kalen: `<path d="M17 52c-3-30 5-39 15-39s18 9 15 39z" fill="#241d24"/>` + body("#5d1f22", "#e0b640") + head("#efd9cd") + `<path d="M21 31c0-12 5-15 11-15s11 3 11 15c-3-5-5-7-11-10-5 3-8 5-11 10z" fill="#241d24"/><path d="M14 58l5-15 8 9zM50 58l-5-15-8 9z" fill="#8c2a2c"/>` + eyes("#b02a25") + brows("#241d24", 2.2) + `<path d="M28.5 39.5h7M29.8 39.5v2.2M34.2 39.5v2.2" stroke="#7a2c2c" stroke-width="1.3"/>`,
    anya: `<path d="M43 30c6 8 3 16 5 24l-6 1z" fill="#b8582a"/>` + body("#3c6b45", "#c9a263") + head("#e8b999") + `<path d="M21 31c0-10 4-14 11-14s11 4 11 14c-5-7-12-8-22 0z" fill="#b8582a"/><path d="M15 24c4-10 12-13 20-12 7 1 11 5 13 10-10-3-22-3-33 2z" fill="#2f5a39"/><path d="M42 15c3-7 8-9 13-9-1 6-5 10-11 12z" fill="#d9534a"/>` + eyes("#2f5a39") + brows("#8a4120", 0.6) + `<path d="M29 40q3 2 6 0" stroke="#8a4a35" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
    sera: body("#8d97a3", "#e0b640") + head("#8d5b3f") + `<path d="M19 40c-2-20 4-27 13-27s15 7 13 27l-5 2V30H34v9h-4v-9h-6v12z" fill="#c9d0d8"/><path d="M32 13v17" stroke="#8d97a3" stroke-width="2"/><path d="M29 14c-2-9 6-11 14-8-4 1-7 4-8 8z" fill="#e0b640"/>` + eyes("#2a2320", 33.5) + `<path d="M29.5 41.5h5" stroke="#5b3323" stroke-width="1.5" stroke-linecap="round"/>`,
    gideon: body("#6b4a2f", "#d9823a") + head("#c98f6b") + `<path d="M21.5 34v2a10.5 11 0 0 0 21 0v-2c-3 4-6 4-10.5 4s-7.5 0-10.5-4z" fill="#4a3426"/><path d="M29 40.5h6" stroke="#c98f6b" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="32" cy="24.5" rx="22" ry="4.2" fill="#3f2c1e"/><path d="M21 24c0-10 3-13 11-13s11 3 11 13z" fill="#533a28"/><path d="M21 21.5h22v3H21z" fill="#d9823a"/>` + eyes("#2a1a10", 32) + `<path d="M33.2 29.5h7.6v5h-7.6z" rx="1" fill="#1d1510"/><path d="M22 28l12 2" stroke="#1d1510" stroke-width="1.2"/>`,
    mystra: `<path d="M14 40c-5-10 3-14 1-22 6 2 6 6 7 8 0-8 6-10 6-19 8 4 7 10 9 14 2-3 3-5 3-8 7 5 4 12 8 16 4 5 2 9 0 13z" fill="#e8743b"/><path d="M19 38c-2-8 4-9 5-15 4 2 5 4 5 6 1-4 4-6 4-10 5 4 5 7 6 9 5 2 7 6 6 12z" fill="#f4b942"/>` + body("#7a2f4f", "#f4b942") + head("#9c6446") + `<path d="M21.5 30c1-7 5-9 10.5-9s9.5 2 10.5 9c-6-5-15-5-21 0z" fill="#e8743b"/>` + eyes("#3a1a10") + brows("#7a2f1a", 0.9) + `<path d="M28.5 40q3.5 2.5 7 0" stroke="#5b2a1c" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
    sybil: `<path d="M13 58c-2-34 6-46 19-46s21 12 19 46z" fill="#2c6e70"/>` + body("#255a5c", "#bfe3df") + head("#b98a6c") + `<path d="M21 34c0-13 4-16 11-16s11 3 11 16c-2-7-5-10-11-10s-9 3-11 10z" fill="#e6e6ea"/><path d="M20 23q12-6 24 0" stroke="#e0b640" stroke-width="2" fill="none"/><path d="M32 17.5l4 4-4 4-4-4z" fill="#7fe0d6" stroke="#e0b640"/><path d="M24.5 33q2.5 2.2 5 0M34.5 33q2.5 2.2 5 0" stroke="#3a2a20" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M29.5 40h5" stroke="#6b3f2c" stroke-width="1.5" stroke-linecap="round"/>`,
    thorne: `<path d="M20 22C11 22 7 16 8 7c4 6 8 7 15 8zM44 22c9 0 13-6 12-15-4 6-8 7-15 8z" fill="#efe3c8"/>` + body("#4a4038", "#a9a29a") + head("#e3ad8c") + `<path d="M20 31c0 20 5 26 12 26s12-6 12-26c-3 5-6 6-12 6s-9-1-12-6z" fill="#a3512a"/><path d="M20 28c0-12 5-16 12-16s12 4 12 16c-7-3-17-3-24 0z" fill="#7d8791"/><path d="M19.5 25.5h25v4h-25z" fill="#59636d"/>` + eyes("#2a1a10", 33) + `<path d="M28.5 41.5h7" stroke="#5a2410" stroke-width="1.8" stroke-linecap="round"/>`,
    orrin: `<g stroke="#e0b640" stroke-width="3" fill="none" opacity=".55"><circle cx="32" cy="30" r="23" stroke-dasharray="4.5 3.5"/></g>` + body("#2f435a", "#e0b640") + head("#ecc7a8") + `<path d="M20 30c-3 1-4 6-1 9l3-2zM44 30c3 1 4 6 1 9l-3-2z" fill="#e6e6ea"/><path d="M22 40c4-3 7-3 10-1 3-2 6-2 10 1-1 6-5 4-10 3-5 1-9 3-10-3z" fill="#f3f3f5"/><path d="M22 20V8h20v12z" fill="#22303f"/><path d="M22 15h20v4H22z" fill="#e0b640"/><path d="M16 20.5h32" stroke="#22303f" stroke-width="3.5" stroke-linecap="round"/><circle cx="27" cy="32" r="4.2" fill="#cfe3ea" stroke="#b58a2a" stroke-width="1.6"/><circle cx="37" cy="32" r="4.2" fill="#cfe3ea" stroke="#b58a2a" stroke-width="1.6"/><path d="M27 32v-2.6M27 32l1.8 1M37 32v-2.6M37 32l1.8 1" stroke="#22303f" stroke-width="1.2" stroke-linecap="round"/>`,
  };
  const portrait = (hero) => `<svg class="face" viewBox="0 0 64 64" aria-hidden="true">${FACES[hero]}</svg>`;

  const line = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    hit: line('<path d="M20 3.5l-1 5.5-9.5 9.5-4-4L15 5z"/><path d="M4.5 13.5l6 6M6.5 17.5L3.5 20.5"/>'),
    guard: line('<path d="M12 3l7.5 2.5V11c0 5-3 8.3-7.5 10-4.5-1.7-7.5-5-7.5-10V5.5z"/>'),
    dodge: line('<path d="M3.5 8.5h10a3 3 0 1 0-3-3M3.5 12.5h15a3 3 0 1 1-3 3M3.5 16.5h7a2.3 2.3 0 1 1-2.3 2.3"/>'),
    parry: line('<path d="M4 4l13 13M20 4L7 17M14.5 19.5l5-5M4.5 14.5l5 5"/>'),
    push: line('<path d="M4 5v14M8 12h12M15 7l5 5-5 5"/>'),
    stop: line('<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>'),
    burn: line('<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-4.5 4-6 4.5-11.5 4 2 5.5 5 5.3 7.7 1-.5 1.5-1.4 1.7-2.4 1 1.7 1.5 3.5 1.5 6.2 0 3.4-2.5 6-6.5 6z"/>'),
    heal: line('<path d="M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20z"/>'),
    charge: line('<path d="M13 3L5.5 13.5H12L11 21l7.5-10.5H12z"/>'),
    haste: line('<path d="M5 6l6 6-6 6M12.5 6l6 6-6 6"/>'),
    recover: line('<path d="M5 12a7 7 0 1 1 2.2 5.1M5 18v-4.5h4.5"/>'),
    cost: line('<path d="M12 3.5c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>'),
    heart: '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5S3.5 15 3.5 9.2A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.4C20.5 15 12 20.5 12 20.5z"/></svg>',
    star: '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/></svg>',
    charm: line('<path d="M8 4l4 5 4-5"/><circle cx="12" cy="14.5" r="5.5"/><path d="M12 12.3v4.4M9.8 14.5h4.4"/>'),
    lock: line('<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
  };

  root.RBC = Object.assign(root.RBC || {}, { portrait, ICONS });
})(self);
