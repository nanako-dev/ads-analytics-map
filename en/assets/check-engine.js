
(function (root) {
  "use strict";
  var CK = root.CK;
  function setData(d) { CK = d; }

  function isWide(cp) {
    var r = CK.eaw, lo = 0, hi = r.length / 2 - 1;
    while (lo <= hi) { var m = (lo + hi) >> 1; if (cp < r[2 * m]) hi = m - 1; else if (cp > r[2 * m + 1]) lo = m + 1; else return true; }
    return false;
  }
  function width(t) { var n = 0; for (var ch of String(t)) n += isWide(ch.codePointAt(0)) ? 2 : 1; return n; }
  function chars(t) { return Array.from(String(t)); }

  function isEmoji(ch) {
    if (CK.decorative.indexOf(ch) >= 0) return false;
    var o = ch.codePointAt(0);
    return o >= 0x1F000 || (o >= 0x2600 && o <= 0x27BF) || o === 0xFE0F || (o >= 0x2B00 && o <= 0x2BFF);
  }
  function uniqSorted(arr) { return Array.from(new Set(arr)).sort(function (a, b) { return a.codePointAt(0) - b.codePointAt(0); }); }

  function editorialFlags(text) {
    var t = String(text), out = [], m;
    var re1 = /([^\p{L}\p{N}_\s])\1+/gu;
    while ((m = re1.exec(t))) out.push("Repeated symbol \"" + m[0] + "”");
    var re2 = /[、。，．,.!！?？・:：;；]{2,}/g;
    while ((m = re2.exec(t))) if (new Set(chars(m[0])).size > 1) out.push("Run of punctuation or symbols \"" + m[0] + "”");
    var deco = uniqSorted(chars(t).filter(function (c) { return CK.decorative.indexOf(c) >= 0; }));
    if (deco.length) out.push("Decorative-looking symbols " + deco.join("") + " (Symbols used to stand out are not allowed. How ★ and 【】 are treated is ❓ in 29)");
    var em = uniqSorted(chars(t).filter(isEmoji));
    if (em.length) out.push("Emoji " + em.join("") + " (invalid characters)");
    var hk = uniqSorted(chars(t).filter(function (c) { var o = c.codePointAt(0); return o >= 0xFF61 && o <= 0xFF9F; }));
    if (hk.length) out.push("Half-width katakana " + hk.join("") + " (invalid characters)");
    if (t !== t.replace(/^\s+|\s+$/g, "")) out.push("Space at the start or end");
    if (t.indexOf("　　") >= 0) out.push("Full-width space (full-width spaces for emphasis are not allowed)");
    if (/[ \t]{2,}/.test(t)) out.push("Two or more spaces in a row");
    if (/(?<!\S)\S(?: \S){2,}(?!\S)/u.test(t)) out.push("Spaces between every character (as in \"今 だ け\")");
    return out;
  }
  function dupKey(t) { return String(t).normalize("NFKC").toLowerCase().replace(/\s+/g, ""); }
  function norm(s) { return String(s || "").normalize("NFKC").toLowerCase().replace(/[\s_\-]+/g, ""); }
  function pyList(a) { return "[" + a.map(function (x) { return "'" + x + "'"; }).join(", ") + "]"; }
  function strip(s) { return String(s).replace(/^\s+|\s+$/g, ""); }

  function pickType(adType) {
    var t = norm(adType);
    if (["", "Count only", "count", "countonly", "None"].indexOf(t) >= 0) return ["Count only", null];
    for (var name in CK.ad) {
      var keys = CK.ad[name].alias.concat([name]).map(norm);
      if (keys.indexOf(t) >= 0) return [name, CK.ad[name]];
    }
    throw new Error("Unknown ad type: " + adType);
  }
  function alias(k) {
    var a = CK.fieldAliases, s = strip(k);
    return a[s.toLowerCase()] !== undefined ? a[s.toLowerCase()] : (a[s] !== undefined ? a[s] : null);
  }

  function adTextCheck(adType, fields) {
    var pt = pickType(adType), name = pt[0], spec = pt[1];
    var given = {}, order = [], unknown = [];
    Object.keys(fields).forEach(function (k) {
      var v = fields[k], key = alias(k);
      if (name === "Responsive display ads" && key === "Headline") key = "Short headline";
      if (key === "CTA headline") key = (spec && spec.items["Headline"] && spec.items["Call to action"]) ? "Headline" : null;
      if (spec && key === "Headline" && !spec.items["Headline"] && spec.items["Long headline"]) key = "Long headline";
      if (spec && !spec.items[key] && key !== "Header") { unknown.push(String(k)); return; }
      var kk = key || String(k);
      if (!given[kk]) { given[kk] = []; order.push(kk); }
      given[kk] = given[kk].concat(Array.isArray(v) ? v.map(function (x) { return x == null ? "" : String(x); }) : [String(v)]);
    });
    var results = [], findings = [];
    var items = spec ? spec.items : (function () { var o = {}; order.forEach(function (k) { o[k] = {max: null}; }); return o; })();
    Object.keys(items).forEach(function (field) {
      var rule = items[field], texts = given[field] || [], seen = {}, shortOk = false;
      texts.forEach(function (text, ix) {
        var i = ix + 1, w = width(text), row = {項目: field, 番号: i, 文: text, 半角換算: w, 気になる点: []};
        var mx = rule.max, alt = rule.alt_max;
        if (mx !== null && mx !== undefined) {
          row.上限 = alt == null ? mx : [mx, alt];
          if (alt == null) { row.残り = mx - w; row.判定 = w <= mx ? "Within limit" : "Over limit (" + (w - mx) + " over)"; }
          else {
            var lo = Math.min(mx, alt), hi = Math.max(mx, alt);
            row.判定 = w <= lo ? "Within limit either way" : (w <= hi ? hi + " fits, but at " + lo + " it is over (official sources disagree)" : "Over limit either way (" + (w - hi) + " over)");
          }
          if (w > (alt == null ? mx : Math.min(mx, alt))) findings.push(field + " " + i + ": " + row.判定 + " (" + w + "/ max " + (alt == null ? mx : mx + " or " + alt) + ")");
        }
        if (rule.short && w <= rule.short) shortOk = true;
        if (!strip(text)) row.気になる点.push("Empty text");
        var flags = editorialFlags(text), k = dupKey(text);
        var dupOn = rule.dup !== undefined ? rule.dup : spec === null;
        if (dupOn && k) { if (seen[k]) flags.push(field + " " + seen[k] + " is repeated (duplicate)"); else seen[k] = i; }
        if (flags.length) { row.気になる点 = row.気になる点.concat(flags); findings.push(field + " " + i + ": " + flags.join(",")); }
        results.push(row);
      });
      if (!spec) return;
      var cnt = rule.count || [0, null], lo2 = cnt[0], hi2 = cnt[1];
      var n = texts.filter(function (t) { return strip(t); }).length;
      if (n < lo2) findings.push(field + ": " + n + " items. Minimum " + lo2 + " Notes");
      if (hi2 != null && n > hi2) findings.push(field + ": " + n + " items. Maximum " + hi2 + " Notes");
      if (rule.rec && texts.length && n < rule.rec) findings.push(field + ": " + n + " items. Help asks for " + rule.rec + " or more (recommended)");
      if (rule.rec_max) {
        var over = []; texts.forEach(function (t, ix) { if (width(t) > rule.rec_max) over.push(ix + 1); });
        if (over.length) findings.push(field + " [" + over.join(", ") + "]: longer than the recommended " + rule.rec_max + " half-width characters (still within the limit, so you can upload. The recommendation is a guide)");
      }
      if (rule.short && texts.length && !shortOk) findings.push(field + ": no text within " + rule.short + " half-width characters (at least 1 is required or recommended)");
      if (rule.needs && texts.length && texts.some(function (t) { return strip(t); }) && !(given[rule.needs] || []).some(function (t) { return strip(t); }))
        findings.push(field + " can't be entered alone (" + rule.needs + " is required first)");
      if (rule.conflict && texts.length) findings.push(field + ": " + rule.conflict);
      if (rule.unit_note && texts.length) findings.push(field + ": " + rule.unit_note);
    });
    if (name === "Sitelinks") {
      var d1 = given["Description 1"] || [], d2 = given["Description 2"] || [];
      for (var i = 0; i < Math.max(d1.length, d2.length); i++) {
        var a = i < d1.length ? strip(d1[i]) : "", b = i < d2.length ? strip(d2[i]) : "";
        if (!!a !== !!b) findings.push("Sitelinks " + (i + 1) + ": Enter both description lines or leave both empty (you can't fill only one)");
      }
      var links = (given["Link text"] || []).filter(function (t) { return strip(t); });
      if (links.length > 0 && links.length < 2) findings.push("Sitelinks need at least 2 to show");
    }
    if (name === "Structured snippets" && given["Header"]) findings.push("Choose headers from the provided list (not checked against the list; 15, 2-20)");
    if (unknown.length) findings.push("Fields not in this type were not counted: " + pyList(unknown) + " (available fields: " + pyList(spec ? Object.keys(spec.items) : []) + ")");
    return {name: name, spec: spec, findings: findings, rows: results};
  }

  function ratioOk(w, h, r) { return Math.abs((w / h) / (r[0] / r[1]) - 1) <= CK.ratioTol; }
  function fmtN(x) { return Number(x).toLocaleString("en-US"); }
  function fmtF(x) { var s = Number.isInteger(x) ? x.toLocaleString("en-US") + ".0" : x.toLocaleString("en-US", {maximumFractionDigits: 12}); return s; }

  function imageCheck(o) {
    var w = parseInt(o.width, 10), h = parseInt(o.height, 10);
    if (!(w > 0) || !(h > 0)) throw new Error("Enter width and height as numbers of 1 or more");
    var kb = (o.sizeKb === null || o.sizeKb === undefined || o.sizeKb === "") ? null : Number(o.sizeKb);
    var raw = strip(o.fileFormat || "").toUpperCase().replace(/^\./, "");
    var ftype = raw ? (CK.typeAliases[raw] || raw) : null;
    var wanted = o.formats && o.formats.length ? o.formats : null;
    var fits = [], near = [], miss = [];
    CK.img.forEach(function (s) {
      if (wanted && wanted.indexOf(s.fmt) < 0) return;
      var name = s.fmt + "／" + s.slot;
      if (!ratioOk(w, h, s.ratio)) { miss.push(name); return; }
      var problems = [], notes = [];
      if (s.min) {
        var mw = s.min[0], mh = s.min[1];
        if (w < mw || h < mh) problems.push("Too small (minimum " + mw + "×" + mh + ")");
        if (s.alt_min && (w < s.alt_min[0] || h < s.alt_min[1]) && !(w < mw || h < mh)) notes.push(s.conflict);
      }
      if (s.note) notes.push(s.note);
      if (s.max_kb !== null && s.max_kb !== undefined) {
        if (kb === null) notes.push("File size not provided, so the size limit (" + fmtN(s.max_kb) + " KB) was not checked");
        else if (kb > s.max_kb) problems.push("File too large (" + fmtF(kb) + " KB. Limit " + fmtN(s.max_kb) + " KB)");
      }
      if (s.types) {
        if (!ftype) notes.push("File type not provided, so the type was not checked");
        else if ((s.maybe || []).indexOf(ftype) >= 0) notes.push(ftype + " is treated differently by help and the API (help: JPG, PNG; the API also allows GIF). Test-upload it first");
        else if (s.types.indexOf(ftype) < 0) problems.push("Format " + ftype + " can't be used (" + s.types.join(",") + ")");
      } else notes.push("The knowledge base has no format rules (not checked)");
      var row = {fmt: s.fmt, slot: s.slot, ratio: s.ratio[0] + ":" + s.ratio[1], 判定: problems.length ? "Doesn't fit" : "Fits", 理由: problems, rec: s.rec ? s.rec[0] + "×" + s.rec[1] : null, 注記: notes, refs: s.refs};
      (problems.length ? near : fits).push(row);
    });
    var upload = null;
    if (!wanted || wanted.indexOf("Image ads (upload)") >= 0) {
      var group = null;
      Object.keys(CK.upload).forEach(function (g) { if (!group && CK.upload[g].some(function (x) { return x[0] === w && x[1] === h; })) group = g; });
      var pr = [], nt = [];
      if (!group) pr.push("Not one of the set sizes (20 types)");
      if (kb === null) nt.push("File size not provided, so the limit (" + CK.uploadMaxKb + " KB) was not checked");
      else if (kb > CK.uploadMaxKb) pr.push("File too large (" + fmtF(kb) + " KB. Limit " + CK.uploadMaxKb + " KB)");
      if (!ftype) nt.push("File type not provided, so the type was not checked");
      else if (CK.uploadTypes.indexOf(ftype) < 0) pr.push("Format " + ftype + " can't be used (GIF, JPG, PNG)");
      upload = {fmt: "Image ads (upload)", slot: group, 判定: pr.length ? "Doesn't fit" : "Fits", 理由: pr, 注記: nt, refs: [{file: "16", key: "D-74"}, {file: "16", key: "Format", sec: "5-2"}]};
    }
    return {w: w, h: h, kb: kb, ftype: ftype, ratio: Math.round(w / h * 10000) / 10000, fits: fits, near: near, miss: miss, upload: upload};
  }

  function ratioName(w, h) {
    var r = w / h, R = CK.v.ratios;
    for (var i = 0; i < R.length; i++) if (Math.abs(r / R[i][1] - 1) <= CK.v.tol) return [R[i][0], R[i][2]];
    return ["Other", r > 1 ? "Landscape" : (r < 1 ? "Portrait" : "Square")];
  }
  function f2(x) { return x.toFixed(2); }
  function f1(x) { return x.toFixed(1); }
  function f3(x) { return x.toFixed(3); }

  function common(w, h, ratio, orient, sizeBytes, ftype, hasVideo, audio) {
    var rows = [], findings = [], V = CK.v;
    function row(item, verdict, detail, refs) { rows.push({項目: item, 判定: verdict, 中身: detail, refs: refs}); if (verdict === "Doesn't fit" || verdict === "Check needed") findings.push(item + ": " + detail); }
    if (ftype === null) row("Format", "Unverified", "Format unknown, so not checked", [{file: "39", key: "V-01"}]);
    else if (V.audioOnly.indexOf(ftype) >= 0) row("Format", "Doesn't fit", ftype + " is an audio-only file. Video is required", [{file: "39", key: "V-03"}]);
    else {
      var nm = Object.prototype.hasOwnProperty.call(V.accepted, ftype) ? V.accepted[ftype] : "?";
      if (nm) row("Format", nm !== "?" ? "Fits" : "Unverified", nm !== "?" ? nm + " (in the list of accepted formats)" : ftype + " couldn't be matched against the list of accepted formats", [{file: "39", key: "V-01"}]);
      else row("Format", "Doesn't fit", ftype + " is not in the list of accepted formats (export as MP4, MOV, WebM, etc.)", [{file: "39", key: "V-01"}]);
    }
    if (!hasVideo) row("Video", "Doesn't fit", "No video stream found", [{file: "39", key: "V-03"}]);
    if (sizeBytes === null) row("File size", "Unverified", "File size not provided, so not checked (limit 256 GB)", [{file: "39", key: "V-02"}]);
    else row("File size", sizeBytes < V.maxBytes ? "Fits" : "Doesn't fit", (sizeBytes / 1048576).toLocaleString("en-US", {minimumFractionDigits: 1, maximumFractionDigits: 1}) + " MB (under the 256 GB limit)", [{file: "39", key: "V-02"}]);
    if (V.recRatios.indexOf(ratio) >= 0) row("Aspect ratio", "Fits", ratio + " (recommended ratio)", [{file: "39", key: "V-04"}]);
    else if (ratio !== "Other") row("Aspect ratio", "Fits", ratio + " (accepted but not recommended; recommended: 16:9, 9:16, 1:1)", [{file: "39", key: "V-04"}]);
    else row("Aspect ratio", "Check needed", w + "×" + h + " (" + f3(w / h) + ") doesn't match any ratio in the list (checked at ±1%). It may get black bars or be rejected", [{file: "39", key: "V-04"}]);
    var tiers = ["16:9", "9:16", "1:1"].indexOf(ratio) >= 0 ? V.res[orient] : null;
    if (tiers) {
      var rec = tiers[0], hd = tiers[1], sd = tiers[2];
      if (w >= rec[0] && h >= rec[1]) row("Resolution", "Fits", w + "×" + h + " (1080p or higher, as recommended)", [{file: "39", key: "V-05"}]);
      else if (w >= hd[0] && h >= hd[1]) row("Resolution", "Check needed", w + "×" + h + " (at least the HD minimum " + hd[0] + "×" + hd[1] + " , but under the recommended " + rec[0] + "×" + rec[1] + " )", [{file: "39", key: "V-06"}]);
      else if (w >= sd[0] && h >= sd[1]) row("Resolution", "Check needed", w + "×" + h + " (SD. Official guidance does not recommend SD)", [{file: "39", key: "V-07"}]);
      else row("Resolution", "Doesn't fit", w + "×" + h + " (under the SD minimum " + sd[0] + "×" + sd[1] + " . It may not be accepted. V-07 in 39 includes guesses)", [{file: "39", key: "V-07"}]);
    } else row("Resolution", "Unverified", w + "×" + h + ". " + ratio + " ratio: the knowledge base has no recommended or minimum resolution", [{file: "39", key: "V-05"}]);
    if (audio === null) rows.push({項目: "Audio", 判定: "Unverified", 中身: "Audio presence not provided", refs: []});
    else if (!audio) rows.push({項目: "Audio", 判定: "Reference", 中身: "No audio (silent). This is not a spec rule. ABCD in 38 recommends using sound", refs: []});
    return [rows, findings];
  }

  function slotCheck(s, dur, ratio, orient) {
    var problems = [], notes = [], extra = null, E = CK.v.eps;
    if (s.ratios && s.ratios.indexOf(ratio) < 0) problems.push("Ratio " + ratio + " is not among this slot's ratios (" + s.ratios.join(",") + ")");
    if (s.must_horizontal && orient !== "Landscape") problems.push("This slot must be landscape");
    if (s.rec_ratios && s.rec_ratios.indexOf(ratio) < 0 && !problems.length) notes.push("This slot's recommended orientation is " + s.rec_ratios.join(","));
    if (dur === null) notes.push("Length unknown, so not checked");
    else {
      var mn = s.min, mx = s.max, alt = s.alt_max;
      if (mn != null && dur < mn - E) problems.push("Too short (" + f2(dur) + " sec. Needs " + mn + " sec or more)");
      if (mx != null && dur > mx + E) problems.push("Too long (" + f2(dur) + " sec. Needs " + mx + " sec or less)");
      else if (alt != null && dur > alt + E) extra = "Within the English version limit (" + mx + " sec), but over the Japanese version limit (" + alt + " sec)";
      if (s.rec_max && dur >= s.rec_max) notes.push(s.rec_max + " sec: shorter is recommended (" + f1(dur) + " sec)");
      if (s.rec_min && dur <= s.rec_min) notes.push(s.rec_min + " sec: longer is recommended (" + f1(dur) + " sec)");
      if (s.rec && Math.abs(dur - s.rec) > 0.5) notes.push("Recommended: " + s.rec + " sec (" + f1(dur) + " sec)");
      if (s.instream_min && dur < s.instream_min && !problems.length) notes.push(s.instream_min + " sec minimum not met, so it won't show as YouTube in-stream (it can still show in in-feed, Shorts, etc.)");
      if (mn == null) notes.push("The minimum length is unverified in the knowledge base");
    }
    if (s.note) notes.push(s.note);
    if (s.conflict) notes.push(s.conflict);
    notes = Array.from(new Set(notes));
    var verdict = problems.length ? "Doesn't fit" : (extra ? "Undetermined (official sources disagree)" : "Fits");
    if (extra) notes.unshift(extra);
    return {fmt: s.fmt, 判定: verdict, 理由: problems, 注記: notes, refs: s.refs};
  }

  function videoCheck(o) {
    var w = parseInt(o.width, 10), h = parseInt(o.height, 10);
    if (!(w > 0) || !(h > 0)) throw new Error("Enter width and height as numbers of 1 or more");
    var dur = (o.duration === null || o.duration === undefined || o.duration === "") ? null : Number(o.duration);
    if (dur !== null && !(dur > 0)) throw new Error("Enter the length in seconds, greater than 0");
    var sizeBytes = o.sizeBytes != null ? o.sizeBytes : ((o.sizeMb === null || o.sizeMb === undefined || o.sizeMb === "") ? null : Math.trunc(Number(o.sizeMb) * 1048576));
    var ftype = strip(o.fileFormat || "").toLowerCase().replace(/^\./, "") || null;
    var rn = ratioName(w, h), ratio = rn[0], orient = rn[1];
    var wanted = o.formats && o.formats.length ? o.formats : null;
    var c = common(w, h, ratio, orient, sizeBytes, ftype, true, o.audio === undefined ? null : o.audio);
    var slots = CK.v.slots.filter(function (s) { return !wanted || wanted.indexOf(s.fmt) >= 0; }).map(function (s) { return slotCheck(s, dur, ratio, orient); });
    var combos = [];
    if (dur !== null) CK.v.combos.forEach(function (cb) { if (cb.orient === orient && cb.lo - CK.v.eps <= dur && dur <= cb.hi + CK.v.eps) combos.push(cb); });
    var fits = slots.filter(function (s) { return s.判定 === "Fits"; }).map(function (s) { return s.fmt; });
    var summary = c[1].slice();
    summary.push(fits.length ? "Slots that fit: " + fits.join(",") : "Fits no slot (see \"By format\" for reasons)");
    return {w: w, h: h, dur: dur, ratio: ratio, orient: orient, ftype: ftype, common: c[0], findings: summary, slots: slots, combos: combos};
  }

  var api = {setData: setData, width: width, editorialFlags: editorialFlags, adTextCheck: adTextCheck, imageCheck: imageCheck, videoCheck: videoCheck};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CKE = api;
})(this);
