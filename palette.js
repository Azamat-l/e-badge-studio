"use strict";

const BadgePalette = (() => {
  const id = name => document.getElementById(name);
  const root = document.documentElement;
  const link = id("link-color");
  const { t } = BadgeI18n;
  // Shell, light-theme ink, dark-theme highlight. Gallery colors are visual estimates.
  const finishes = {
    "Nano": {
      green: ["#c2e465","#496715","#c4e979"],
      blue: ["#90d6df","#106575","#80dcea"],
      purple: ["#c2a8e8","#704596","#d2b4ff"],
      orange: ["#f39853","#944609","#ffb175"],
      silver: ["#c6c7cb","#505660","#d0d5df"]
    },
    "Nikko": {
      silver: ["#d2d1d6","#545869","#d6d9e8"],
      purple: ["#c6afd9","#735282","#d9bce9"],
      orange: ["#e8a486","#92442b","#f6b498"]
    },
    "Niji": {
      pink: ["#efb8ce","#96365e","#ffb2d1"],
      blue: ["#9ab7f1","#335a9b","#aac9ff"],
      yellow: ["#f6df66","#725908","#f5d960"]
    },
    "Brio": {
      blue: ["#b6d6ee","#316886","#a4d6fa"],
      pink: ["#e7afd0","#874369","#f8b4db"]
    },
    "Blink": {
      purple: ["#c1b2ea","#5e5092","#c9b9ff"],
      ivory: ["#eee8dd","#665947","#f3e7d5"],
      pink: ["#efc7e0","#904874","#f6c6e4"]
    },
    "Polly": {silver:["#a5a8b0","#465367","#c0c8d6"]},
    "Nemo": {black:["#303134","#36393d","#b2b6bf"]},
    "Buddy": {green:["#888851","#595e29","#cacc88"]}
  };
  const colors = new Map();
  for (const [family,shades] of Object.entries(finishes)) {
    for (const [name,[shell,ink,highlight]] of Object.entries(shades)) {
      const metallic = family === "Nikko";
      const rgb = shell.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255);
      colors.set(family+"-"+name, {family,name,shell,ink,highlight,metallic,rgb});
    }
  }

  function saved(key, fallback) {
    try { return localStorage.getItem("beambox-"+key) || fallback; } catch { return fallback; }
  }
  function save(key,value) {
    try { localStorage.setItem("beambox-"+key,value); } catch {}
  }
  function readColor(key) {
    const value = saved(key);
    return colors.has(value) ? value : "Nano-green";
  }
  let selected = readColor("case");
  let accent = readColor("accent");
  link.checked = saved("linked","yes") === "yes";

  function apply() {
    const finish = colors.get(selected);
    const ui = colors.get(link.checked ? selected : accent);
    root.dataset.metallic = String(finish.metallic);
    root.style.setProperty("--case",finish.shell);
    root.style.setProperty("--highlight",ui.highlight);
    root.style.setProperty("--accent-ink",ui.ink);
    id("accent-options").hidden = link.checked;
    id("model-title").textContent = finish.metallic ? "Nikko" : "Nano";
    id("model-stand").hidden = !finish.metallic;
    const label = t("caseColor")+" · "+finish.family+" · "+t(finish.name);
    id("palette-button").title = label;
    id("palette-button").setAttribute("aria-label",label);
  }

  function group(parent,legend,entries,kind) {
    const field = document.createElement("fieldset");
    const title = document.createElement("legend");
    title.textContent = legend;
    field.append(title);
    for (const [key,finish] of entries) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = kind;
      input.value = key;
      input.checked = (kind === "case" ? selected : accent) === key;
      input.style.setProperty("--swatch",finish.shell);
      input.classList.toggle("metal",finish.metallic);
      const name = t(finish.name);
      label.title = finish.family+" · "+name;
      input.setAttribute("aria-label",label.title);
      label.append(input);
      if (kind === "case") {
        const caption = document.createElement("span");
        caption.textContent = ["Nano","Nikko"].includes(finish.family) ? name : finish.family;
        label.append(caption);
      }
      field.append(label);
    }
    parent.append(field);
  }
  function build() {
    const cases = id("case-options"), accents = id("accent-options");
    cases.replaceChildren();
    accents.replaceChildren();
    const entries = [...colors];
    group(cases,"Nano",entries.filter(([,c])=>c.family==="Nano"),"case");
    group(cases,"Nikko · Metallic",entries.filter(([,c])=>c.metallic),"case");
    group(cases,t("otherColors"),entries.filter(([,c])=>!c.metallic && c.family!=="Nano"),"case");
    group(accents,t("accentColor"),entries,"accent");
    apply();
  }
  id("palette").addEventListener("change",({target})=>{
    if (target === link) {
      if (!link.checked) {
        accent = selected;
        id("accent-options").querySelector('[value="'+accent+'"]').checked = true;
        save("accent",accent);
      }
      save("linked",link.checked ? "yes" : "no");
    } else if (colors.has(target.value)) {
      if (target.name === "case") selected = target.value;
      else accent = target.value;
      save(target.name,target.value);
    }
    apply();
  });
  document.addEventListener("badge-language",build);
  build();
  return { get current() { return colors.get(selected); } };
})();
