export const TICK_HZ = 20;
export const PROTOCOL = 3;

export const PLAYER = { hw: 0.38, h: 1.6, walk: 7.5, sprint: 11, jump: 10.5, air: 0.55 };

export const CHARACTERS = [
  { id: 'bucko', name: 'Bucko', sprite: 'bucko', color: '#2ec4c0' },
  { id: 'mintzy', name: 'MinTzy', sprite: 'mintzy', color: '#a6e22e' },
];

export const ROLES = {
  treiber: { name: 'Treiber', desc: 'F scheucht PinkBros aus Verstecken und treibt sie vor sich her.' },
  faenger: { name: 'Fänger', desc: 'Größere Netzreichweite und schnelleres Nachladen.' },
};

export const NET = { range: 2.7, rangeFaenger: 3.5, cone: 0.42, cooldown: 0.75, cooldownFaenger: 0.45 };

export const GADGETS = [
  { id: 'net', key: '1', name: 'Fangnetz', unlock: 0, icon: '🥅', desc: 'Linksklick: fängt PinkBros auf kurze Distanz.' },
  { id: 'scan', key: '2', name: 'Scanner', unlock: 1, icon: '📡', desc: 'Zeigt versteckte PinkBros und entlarvt Trickser-Kopien – für beide Spieler.' },
  { id: 'bait', key: '3', name: 'Köder', unlock: 2, icon: '🍩', desc: 'Wirft einen Donut. Naschkatzen und Höhenflieger kommen angelaufen.' },
  { id: 'hook', key: '4', name: 'Greifhaken', unlock: 3, icon: '🪝', desc: 'Auf leuchtende Haken zielen: zieht dich zu neuen Wegen hinauf.' },
];

// Verhaltensweisen der PinkBro-Varianten. "hint" erscheint nach einem missglückten Fang.
export const VARIANTS = {
  pinkbro: { name: 'PinkBro', title: 'Flitzer', sprite: 'pinkbro', speed: 6.4, fear: 9, hint: 'Flitzer fliehen geradeaus vom Nächsten weg – kreist ihn zu zweit ein!' },
  gelb: { name: 'GoldBro', title: 'Naschkatze', sprite: 'gelb', speed: 7.4, fear: 10, bait: true, hint: 'Naschkatzen sind schnell, aber Köder (3) können sie nicht widerstehen.' },
  blau: { name: 'BlueBro', title: 'Versteckspieler', sprite: 'blau', speed: 7, fear: 7, hider: true, hint: 'Versteckspieler wechseln das Versteck. Scanner (2) zeigt, wo – der Treiber scheucht, der Fänger wartet am Ausgang.' },
  volty: { name: 'VoltyBro', title: 'Blitz', sprite: 'volty', speed: 14, fear: 8, dasher: true, hint: 'Blitze sprinten nur kurz. Wenn die Funken erlöschen, lädt er auf – dann zugreifen!' },
  shroomy: { name: 'ShroomyBro', title: 'Trickser', sprite: 'shroomy', speed: 6.2, fear: 6, trickster: true, hint: 'Trickser erschaffen Sporen-Kopien. Der Scanner (2) zeigt, welcher echt ist.' },
  frosty: { name: 'FrostyBro', title: 'Eisschild', sprite: 'frosty', speed: 4.4, fear: 12, shield: true, hint: 'Eisschilde blocken von vorn. Einer lenkt ihn ab, der andere greift von hinten!' },
  astro: { name: 'AstroBro', title: 'Höhenflieger', sprite: 'astro', speed: 6, fear: 7, flyer: true, bait: true, hint: 'Höhenflieger springen auf hohe Posten. Greifhaken (4) oder Köder (3) holen ihn ein.' },
  gruen: { name: 'HopBro', title: 'Hüpfer', sprite: 'gruen', speed: 6.6, fear: 8, hopper: true, hint: 'Hüpfer springen über Lücken. Schneidet ihm den Landeplatz ab!' },
};

export const WORLDS = [
  { id: 'roof', name: 'Rooftops', sub: 'Dächer über der Pinkstadt' },
  { id: 'beach', name: 'Strandpromenade', sub: 'Sand, Stege und Sonnenschirme' },
  { id: 'fair', name: 'Geisterjahrmarkt', sub: 'Zelte, Lichter und Nebel' },
  { id: 'factory', name: 'Neonfabrik', sub: 'Fließbänder unter Neonlicht' },
  { id: 'cloud', name: 'Wolkenstation', sub: 'Hoch über den Wolken' },
];

export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}
