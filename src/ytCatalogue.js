// YouTube DJ AI song-picking catalogue + occasion logic.
//
// Honest scope: this is a CURATED catalogue of real YouTube videos
// (every ID verified against YouTube oEmbed when added), not live
// YouTube search — there is no YouTube Data API key in the app.
// The AI maps the brief to an occasion, orders songs on an energy
// arc, and the user can re-pick / shuffle / choose manually.
import { parseBrief } from "./brief.js";
import { ytTrack, dedupeYtQueue } from "./youtube.js";

// energy: 1 soft … 5 peak dance. Filled by verified catalogue data.
export const YT_CATALOGUE = {
  "haldi": [
    {"id": "hEHNef66HT0", "title": "Navrai Majhi", "artist": "Sony Music India", "energy": 3},
    {"id": "ta-W16uw7zg", "title": "Kabira Encore", "artist": "Dharma Productions", "energy": 2},
    {"id": "64HMtTbBEx8", "title": "Chitta Kukkad", "artist": "Neha Bhasin", "energy": 3},
    {"id": "-h3enp1vbnI", "title": "Baari Barsi", "artist": "YRF", "energy": 4},
    {"id": "SD4Z8dlZPd8", "title": "Genda Phool", "artist": "Sony Music India", "energy": 4},
    {"id": "ACf4imlRc84", "title": "Badhaai Do Title Track", "artist": "Zee Music Company", "energy": 4},
    {"id": "9UDkYz64ehA", "title": "Ambarsariya Fukrey", "artist": "T-Series", "energy": 3},
    {"id": "0_jqfezGhjI", "title": "Din Shagna Da", "artist": "T-Series", "energy": 2},
    {"id": "YpkJO_GrCo0", "title": "Laung Laachi", "artist": "T-Series Apna Punjab", "energy": 2},
    {"id": "8p8ZIE3riEU", "title": "Gud Naal", "artist": "Saregama Music", "energy": 3},
    {"id": "UFYSJ5arOyE", "title": "Madhaniya", "artist": "Neha Bhasin", "energy": 2},
    {"id": "Gx_Rqsq1DIw", "title": "Shubhaarambh", "artist": "Sony Music India", "energy": 3}
  ],
  "mehendi": [
    {"id": "ZTpxYgX6RPU", "title": "Mehendi Hai Rachnewali", "artist": "SonyMusicIndiaVEVO", "energy": 2},
    {"id": "mA_h4iQJhoU", "title": "Mehndi Laga Ke Rakhna", "artist": "YRF Music", "energy": 3},
    {"id": "b54oABKKV7E", "title": "Bole Chudiyan", "artist": "Sony Music India", "energy": 4},
    {"id": "zpsVpnvFfZQ", "title": "Chittiyaan Kalaiyaan", "artist": "T-Series", "energy": 4},
    {"id": "yb4oCde7Zqs", "title": "London Thumakda", "artist": "T-Series", "energy": 5},
    {"id": "DlCT0mL7rnU", "title": "Desi Girl", "artist": "Sony Music India", "energy": 4},
    {"id": "caoGNx1LF2Q", "title": "Ghagra", "artist": "T-Series", "energy": 4},
    {"id": "52deq20h6Q4", "title": "Radha", "artist": "Sony Music India", "energy": 4},
    {"id": "BzcKINXf-rs", "title": "Chogada", "artist": "T-Series", "energy": 5},
    {"id": "Jh_VKJAEnUY", "title": "Dholida", "artist": "Saregama Music", "energy": 4},
    {"id": "87JIOAX3njM", "title": "What Jhumka?", "artist": "Saregama Music", "energy": 4},
    {"id": "QrbIx5qBDJk", "title": "Cutiepie", "artist": "Sony Music India", "energy": 4}
  ],
  "sangeet": [
    {"id": "jCEdTq3j-0U", "title": "Gallan Goodiyaan", "artist": "T-Series", "energy": 5},
    {"id": "LYEqeUr-158", "title": "Sauda Khara Khara", "artist": "Zee Music Company", "energy": 5},
    {"id": "4WRJHbL4dAk", "title": "Kala Chashma", "artist": "Zee Music Company", "energy": 5},
    {"id": "_KhQT-LGb-4", "title": "Aankh Marey", "artist": "T-Series", "energy": 5},
    {"id": "NTHz9ephYTw", "title": "Kar Gayi Chull", "artist": "Sony Music India", "energy": 4},
    {"id": "8LZgzAZ2lpQ", "title": "Abhi Toh Party Shuru Hui Hai", "artist": "T-Series", "energy": 4},
    {"id": "II2EO3Nw4m0", "title": "Badtameez Dil", "artist": "T-Series", "energy": 4},
    {"id": "1cDoRqPnCXU", "title": "Dilliwali Girlfriend", "artist": "T-Series", "energy": 4},
    {"id": "D_DGB6-gYRU", "title": "Nachde Ne Saare", "artist": "Jasleen Royal", "energy": 4},
    {"id": "RpuhD_xKadk", "title": "Sweety Tera Drama", "artist": "Zee Music Company", "energy": 4},
    {"id": "PaDaoNnOQaM", "title": "Mauja Hi Mauja", "artist": "T-Series", "energy": 5},
    {"id": "w_HaezV0DqI", "title": "Sadi Gali", "artist": "T-Series", "energy": 4}
  ],
  "baraat": [
    {"id": "MhgURCPNoD0", "title": "Morni Banke", "artist": "T-Series", "energy": 5},
    {"id": "IFP3Jc5ztgg", "title": "Tunak Tunak Tun", "artist": "D Records", "energy": 5},
    {"id": "x9WO2ieJMYk", "title": "Mundian To Bach Ke", "artist": "Altra Moda Music", "energy": 5},
    {"id": "9kSVs8u5H80", "title": "Dhol Jageero Da", "artist": "Moviebox Record Label", "energy": 5},
    {"id": "NuTx6Q4151s", "title": "Punjabi Wedding Song", "artist": "SonyMusicIndiaVEVO", "energy": 5},
    {"id": "_2XqcdqTaFo", "title": "Nagada Nagada", "artist": "T-Series Bollywood Classics", "energy": 5},
    {"id": "7s-uPDOEV-g", "title": "Aahun Aahun", "artist": "Pritam", "energy": 5},
    {"id": "GFljvZMZI0U", "title": "Soni De Nakhre", "artist": "T-Series", "energy": 5},
    {"id": "-99Z8E1pOrs", "title": "OH Ho Ho Ho (Ishq Tera Tadpave)", "artist": "Sukhbir", "energy": 5},
    {"id": "ZHFX_5X14-8", "title": "Billo Rani", "artist": "T-Series", "energy": 4},
    {"id": "QC3jhLUdp9w", "title": "Jhoom Barabar Jhoom", "artist": "YRF Music", "energy": 4},
    {"id": "KTE6S-Pmhpw", "title": "Ho Jayegi Balle Balle", "artist": "Sony Music India", "energy": 5}
  ],
  "wedding": [
    {"id": "udra3Mfw2oo", "title": "London Thumakda", "artist": "T-Series", "energy": 5},
    {"id": "jCEdTq3j-0U", "title": "Gallan Goodiyaan", "artist": "T-Series", "energy": 4},
    {"id": "HgIW7P4dsXU", "title": "Nachde Ne Saare", "artist": "Zee Music Company", "energy": 4},
    {"id": "zpsVpnvFfZQ", "title": "Chittiyaan Kalaiyaan", "artist": "T-Series", "energy": 4},
    {"id": "MhgURCPNoD0", "title": "Morni Banke", "artist": "T-Series", "energy": 5},
    {"id": "LYEqeUr-158", "title": "Sauda Khara Khara", "artist": "Zee Music Company", "energy": 5},
    {"id": "1YBl3Zbt80A", "title": "Badri Ki Dulhania", "artist": "T-Series", "energy": 5},
    {"id": "RpuhD_xKadk", "title": "Sweety Tera Drama", "artist": "Zee Music Company", "energy": 4},
    {"id": "1LVpuWpRs3I", "title": "Din Shagna Da", "artist": "T-Series", "energy": 2},
    {"id": "ZHsKQ_R0ZqI", "title": "Gal Mitthi Mitthi", "artist": "SonyMusicIndiaVEVO", "energy": 3},
    {"id": "hEHNef66HT0", "title": "Navrai Majhi", "artist": "Sony Music India", "energy": 3},
    {"id": "mVxMqmeeLXc", "title": "Cutiepie", "artist": "SonyMusicIndiaVEVO", "energy": 4}
  ],
  "romantic": [
    {"id": "IJq0yyWug1k", "title": "Tum Hi Ho", "artist": "T-Series", "energy": 1},
    {"id": "g6fnFALEseI", "title": "Kesariya", "artist": "SonyMusicIndiaVEVO", "energy": 2},
    {"id": "gvyUuxdRdR4", "title": "Raataan Lambiyan", "artist": "Sony Music India", "energy": 2},
    {"id": "Qdz5n1Xe5Qo", "title": "Tera Ban Jaunga", "artist": "T-Series", "energy": 1},
    {"id": "SAcpESN_Fk4", "title": "Dil Diyan Gallan", "artist": "YRF", "energy": 2},
    {"id": "xRb8hxwN5zc", "title": "Agar Tum Saath Ho", "artist": "T-Series", "energy": 1},
    {"id": "Aq1o2C0DL-s", "title": "Shayad", "artist": "SonyMusicIndiaVEVO", "energy": 1},
    {"id": "ElZfdU54Cp8", "title": "Apna Bana Le", "artist": "Zee Music Company", "energy": 1},
    {"id": "AgX2II9si7w", "title": "Tujhe Kitna Chahne Lage", "artist": "T-Series", "energy": 1},
    {"id": "TmRgK-pXH9c", "title": "Humnava Mere", "artist": "T-Series", "energy": 2},
    {"id": "gIOea2pgfIo", "title": "Tere Sang Yaara", "artist": "Zee Music Company", "energy": 2},
    {"id": "cgmhimjsczk", "title": "Janam Janam", "artist": "Sony Music India", "energy": 1}
  ],
  "party": [
    {"id": "NTHz9ephYTw", "title": "Kar Gayi Chull", "artist": "Sony Music India", "energy": 5},
    {"id": "4WRJHbL4dAk", "title": "Kala Chashma", "artist": "Zee Music Company", "energy": 5},
    {"id": "8LZgzAZ2lpQ", "title": "Abhi Toh Party Shuru Hui Hai", "artist": "T-Series", "energy": 5},
    {"id": "kl8AP_dTfg4", "title": "Saturday Saturday", "artist": "SonyMusicIndiaVEVO", "energy": 5},
    {"id": "_KhQT-LGb-4", "title": "Aankh Marey", "artist": "T-Series", "energy": 5},
    {"id": "II2EO3Nw4m0", "title": "Badtameez Dil", "artist": "T-Series", "energy": 4},
    {"id": "eHjwuNhJXw4", "title": "Gallan Kardi", "artist": "Tips Official", "energy": 4},
    {"id": "_cPHiwPqbqo", "title": "Coca Cola", "artist": "T-Series", "energy": 5},
    {"id": "yIIGQB6EMAM", "title": "Bom Diggy Diggy", "artist": "T-Series", "energy": 5},
    {"id": "bwpq-1EXwJE", "title": "High Heels Te Nachche", "artist": "T-Series", "energy": 5},
    {"id": "EEX_XM6SxmY", "title": "Tamma Tamma Again", "artist": "T-Series", "energy": 5},
    {"id": "YxWlaYCA8MU", "title": "Jhoome Jo Pathaan", "artist": "YRF", "energy": 5}
  ],
  "punjabi": [
    {"id": "dZ0fwJojhrs", "title": "Lahore", "artist": "T-Series", "energy": 4},
    {"id": "hjWf8A0YNSE", "title": "High Rated Gabru", "artist": "T-Series", "energy": 5},
    {"id": "jRszQSQZu1o", "title": "Suit Suit", "artist": "T-Series", "energy": 4},
    {"id": "z-ZEHL4Df-A", "title": "Patola", "artist": "T-Series", "energy": 4},
    {"id": "GVhmynWOPoM", "title": "Proper Patola", "artist": "SonyMusicIndiaVEVO", "energy": 5},
    {"id": "8qs2dZO6wcc", "title": "Naah", "artist": "Sony Music India", "energy": 5},
    {"id": "VNs_cCtdbPc", "title": "Brown Munde", "artist": "AP Dhillon", "energy": 4},
    {"id": "dCmp56tSSmA", "title": "Born To Shine", "artist": "Diljit Dosanjh", "energy": 4},
    {"id": "cl0a3i2wFcc", "title": "G.O.A.T.", "artist": "Diljit Dosanjh", "energy": 4},
    {"id": "ejYe2GwBEJ0", "title": "Kinni Kinni", "artist": "Diljit Dosanjh", "energy": 4},
    {"id": "LK7-_dgAVQE", "title": "Tauba Tauba", "artist": "Saregama Music", "energy": 5},
    {"id": "mH_LFkWxpI0", "title": "Lover", "artist": "Diljit Dosanjh", "energy": 4}
  ],
  "retro90s": [
    {"id": "iSUK1QoK9-E", "title": "Pehla Nasha", "artist": "Saregama Music", "energy": 2},
    {"id": "O3q6OZbjgKU", "title": "Tujhe Dekha Toh", "artist": "YRF", "energy": 2},
    {"id": "9u-r5W4WVO4", "title": "Tip Tip Barsa Paani", "artist": "Shemaroo Filmi Gaane", "energy": 4},
    {"id": "bKZTnnFU9HA", "title": "Kuch Kuch Hota Hai", "artist": "Sony Music India", "energy": 3},
    {"id": "fTauOK8J-U8", "title": "Ek Ladki Ko Dekha", "artist": "Vidhu Vinod Chopra Films", "energy": 2},
    {"id": "Yqj1_V90KJo", "title": "Chura Ke Dil Mera", "artist": "Ishtar Music", "energy": 4},
    {"id": "fT4vP4PnLxg", "title": "Tu Cheez Badi Hai Mast Mast", "artist": "Shemaroo Filmi Gaane", "energy": 5},
    {"id": "KC-DuX51NY0", "title": "Yeh Kaali Kaali Aankhen", "artist": "Ishtar Music", "energy": 4},
    {"id": "lZ2PhyBF3GQ", "title": "Dil To Pagal Hai", "artist": "YRF", "energy": 3},
    {"id": "r7cUMWxS6Xo", "title": "Aaye Ho Meri Zindagi Mein", "artist": "Tips Official", "energy": 2},
    {"id": "QKfGl39ZJWI", "title": "Pardesi Pardesi Jana Nahi", "artist": "Tips Official", "energy": 3},
    {"id": "pKsD2GiQhOo", "title": "Dheere Dheere Se Meri Zindagi Mein Aana", "artist": "T-Series Bollywood Classics", "energy": 2}
  ],
  "gym": [
    {"id": "4VmT550LiSU", "title": "High Rated Gabru", "artist": "Guru Randhawa", "energy": 5},
    {"id": "jMfvlh0tjyo", "title": "Dangal - Title Track", "artist": "Zee Music Company", "energy": 5},
    {"id": "puKD3nkB1h4", "title": "Ziddi Dil", "artist": "Zee Music Company", "energy": 4},
    {"id": "9iIX4PBplAY", "title": "Kar Har Maidaan Fateh", "artist": "T-Series", "energy": 5},
    {"id": "tzWLrPUnIwY", "title": "Sultan Title Song", "artist": "YRF", "energy": 5},
    {"id": "bnqLzCsffwY", "title": "Chak De India", "artist": "YRF", "energy": 5},
    {"id": "jFGKJBPFdUA", "title": "Apna Time Aayega", "artist": "Zee Music Company", "energy": 4},
    {"id": "IjBAgWKW12Y", "title": "Brothers Anthem", "artist": "Sony Music India", "energy": 5},
    {"id": "8DMF0U6xV78", "title": "Lakshya - Title Track", "artist": "SonyMusicIndiaVEVO", "energy": 4},
    {"id": "cF2yqyiJACk", "title": "Soorma Anthem", "artist": "SonyMusicIndiaVEVO", "energy": 4},
    {"id": "l_MyUGq7pgs", "title": "Malhari", "artist": "Sony Music India", "energy": 5},
    {"id": "Ax0G_P2dSBw", "title": "Zinda", "artist": "Sony Music India", "energy": 5}
  ],
  "birthday": [
    {"id": "jCEdTq3j-0U", "title": "Gallan Goodiyaan", "artist": "T-Series", "energy": 5},
    {"id": "udra3Mfw2oo", "title": "London Thumakda", "artist": "T-Series", "energy": 5},
    {"id": "NTHz9ephYTw", "title": "Kar Gayi Chull", "artist": "Sony Music India", "energy": 5},
    {"id": "8LZgzAZ2lpQ", "title": "Abhi Toh Party Shuru Hui Hai", "artist": "T-Series", "energy": 5},
    {"id": "4WRJHbL4dAk", "title": "Kala Chashma", "artist": "Zee Music Company", "energy": 5},
    {"id": "IxWZndLkXNM", "title": "The Breakup Song", "artist": "Sony Music India", "energy": 4},
    {"id": "_cPHiwPqbqo", "title": "Coca Cola", "artist": "T-Series", "energy": 4},
    {"id": "LK7-_dgAVQE", "title": "Tauba Tauba", "artist": "Saregama Music", "energy": 4},
    {"id": "yIIGQB6EMAM", "title": "Bom Diggy Diggy", "artist": "T-Series", "energy": 5},
    {"id": "D_DGB6-gYRU", "title": "Nachde Ne Saare", "artist": "Jasleen Royal", "energy": 4},
    {"id": "vu5-aKf_QqA", "title": "Aankh Marey", "artist": "T-Series", "energy": 5},
    {"id": "OljkSVLIt6c", "title": "Saturday Saturday", "artist": "Sony Music India", "energy": 5}
  ],
  "sufi": [
    {"id": "T94PHkuydcw", "title": "Kun Faya Kun", "artist": "T-Series", "energy": 3},
    {"id": "jxpgu8RnnfM", "title": "Bhar Do Jholi Meri", "artist": "T-Series", "energy": 3},
    {"id": "z4RvWbJlbPU", "title": "Khwaja Mere Khwaja", "artist": "Sony Music India", "energy": 2},
    {"id": "a18py61_F_w", "title": "Tajdar-e-Haram", "artist": "Coke Studio Pakistan", "energy": 3},
    {"id": "kw4tT7SCmaY", "title": "Afreen Afreen", "artist": "Coke Studio Pakistan", "energy": 2},
    {"id": "7SDrjwtfKMk", "title": "Chaap Tilak", "artist": "Coke Studio Pakistan", "energy": 3},
    {"id": "Gar-Vw9UzVs", "title": "Dam Mast Qalandar", "artist": "Coke Studio Pakistan", "energy": 4},
    {"id": "8Tq7kljyYMU", "title": "Tu Kuja Man Kuja", "artist": "Nusrat Fateh Ali Khan", "energy": 2},
    {"id": "Waw-9gdE2lY", "title": "Piya Re Piya Re", "artist": "Nusrat Fateh Ali Khan", "energy": 3},
    {"id": "YcVrsi7bq2M", "title": "Sanson Ki Maala Pe", "artist": "Nusrat Fateh Ali Khan", "energy": 3},
    {"id": "GBXY_Wf7sK4", "title": "Jind Meri Mahi Mahi", "artist": "Nusrat Fateh Ali Khan", "energy": 3},
    {"id": "aLmeVWZAGTI", "title": "Chisht Ke Tajewar", "artist": "Nusrat Fateh Ali Khan", "energy": 3}
  ],
  "roadtrip": [
    {"id": "fdubeMFwuGs", "title": "Ilahi", "artist": "T-Series", "energy": 3},
    {"id": "9coA7bcpJII", "title": "Dil Chahta Hai", "artist": "T-Series", "energy": 3},
    {"id": "R0XjwtP_iTY", "title": "Khaabon Ke Parinday", "artist": "T-Series", "energy": 3},
    {"id": "2mWaqsC3U7k", "title": "Phir Se Ud Chala", "artist": "T-Series", "energy": 2},
    {"id": "8HDTS80dlr4", "title": "Patakha Guddi", "artist": "T-Series", "energy": 4},
    {"id": "7mTDBsdfw88", "title": "Safarnama", "artist": "T-Series", "energy": 2},
    {"id": "Mo5tQDcs__g", "title": "Aao Milo Chalen", "artist": "T-Series", "energy": 3},
    {"id": "eEeX2QMlSlo", "title": "Yun Hi Chala Chal", "artist": "T-Series Bollywood Classics", "energy": 3},
    {"id": "8kMv5ssr6Dw", "title": "Roobaroo", "artist": "SonyMusicIndiaVEVO", "energy": 3},
    {"id": "npao6yCXcGs", "title": "Safar", "artist": "SonyMusicIndiaVEVO", "energy": 2},
    {"id": "Isb7WV4d17I", "title": "Sooraj Ki Bahoon Mein", "artist": "T-Series", "energy": 3},
    {"id": "_9geEbZIAJM", "title": "O Humdum Suniyo Re", "artist": "YRF", "energy": 4}
  ]
};

export const YT_OCCASIONS = [
  { id: "haldi", label: "Haldi", arc: "soft-peak", mood: "Feel-good wedding", mode: "Party",
    re: /\b(haldi|pithi|ubtan|turmeric)\b/ },
  { id: "mehendi", label: "Mehendi", arc: "soft-peak", mood: "Feel-good wedding", mode: "Party",
    re: /\b(mehendi|mehndi|mehandi|henna)\b/ },
  { id: "sangeet", label: "Sangeet", arc: "build-peak", mood: "Feel-good wedding", mode: "Party",
    re: /\b(sangeet|sangit|family dance|ladies sangeet)\b/ },
  { id: "baraat", label: "Baraat", arc: "peak", mood: "High energy", mode: "Party",
    re: /\b(baraat|barat|ghodi|dhol baja|band baja|nikasi)\b/ },
  { id: "wedding", label: "Wedding / Shaadi", arc: "build-peak", mood: "Feel-good wedding", mode: "Party",
    re: /\b(wedding|shaadi|shadi|reception|dulhan|dulha|vivah|marriage)\b/ },
  { id: "romantic", label: "Romantic / Slow", arc: "flat-soft", mood: "Romantic", mode: "Chill",
    re: /\b(romantic|slow songs?|slow gaane|love songs?|date night|pyaar|ishq|purane gaane|soft songs?|dheere)\b/ },
  { id: "punjabi", label: "Punjabi Party", arc: "peak", mood: "High energy", mode: "Party",
    re: /\b(punjabi|bhangra|dhol)\b/ },
  { id: "retro90s", label: "90s Retro", arc: "build-peak", mood: "Nostalgic", mode: "Party",
    re: /\b(90s|90's|nineties|retro|old is gold|purane|evergreen|kumar sanu|udit narayan|alka yagnik)\b/ },
  { id: "gym", label: "Gym / Workout", arc: "peak", mood: "High energy", mode: "Festival",
    re: /\b(gym|workout|exercise|running|cardio|beast mode|pump|motivation)\b/ },
  { id: "birthday", label: "Birthday", arc: "build-peak", mood: "Feel-good", mode: "Party",
    re: /\b(birthday|janamdin|bday|cake cutting)\b/ },
  { id: "sufi", label: "Sufi / Qawwali", arc: "flat-soft", mood: "Nostalgic", mode: "Chill",
    re: /\b(sufi|qawwali|qawali|devotional|bhajan|spiritual)\b/ },
  { id: "roadtrip", label: "Road Trip", arc: "wave", mood: "Feel-good", mode: "Party",
    re: /\b(road trip|long drive|drive|driving|safar|highway|travel)\b/ },
  { id: "party", label: "Bollywood Party", arc: "build-peak", mood: "High energy", mode: "Party",
    re: /\b(party|bollywood|dance|club|house party|dhamaka|full power|bangers?)\b/ }
];

const clean = (s) => ` ${String(s || "").toLowerCase().replace(/\s+/g, " ").trim()} `;

// Map free text (English/Hinglish) to a catalogue occasion.
// Returns { occasion, matched, parsed } — matched=false means we
// fell back to the closest set and should say so honestly.
export function detectYtOccasion(text = "") {
  const t = clean(text);
  const parsed = parseBrief(text);
  // "no sad / no romantic" should not trigger romantic.
  const scrubbed = t.replace(/\b(no|not|avoid|without|skip)\s+(sad|romantic|love|slow)\b[^,.]*/g, " ");
  for (const occ of YT_OCCASIONS) if (occ.re.test(scrubbed)) return { occasion: occ, matched: true, parsed };
  // Fall back through the shared brief parser's occasion/era/genre hints.
  const byId = (id) => YT_OCCASIONS.find(o => o.id === id);
  if (parsed.eras?.some(e => e.id === "90s" || e.id === "retro")) return { occasion: byId("retro90s"), matched: true, parsed };
  if (parsed.occasion?.id === "wedding") return { occasion: byId("wedding"), matched: true, parsed };
  if (parsed.occasion?.id === "romantic" || parsed.occasion?.id === "breakup") return { occasion: byId("romantic"), matched: true, parsed };
  if (parsed.occasion?.id === "gym") return { occasion: byId("gym"), matched: true, parsed };
  if (parsed.occasion?.id === "birthday") return { occasion: byId("birthday"), matched: true, parsed };
  if (parsed.occasion?.id === "sufi-night") return { occasion: byId("sufi"), matched: true, parsed };
  if (parsed.occasion?.id === "road-trip") return { occasion: byId("roadtrip"), matched: true, parsed };
  if (parsed.genres?.includes("Punjabi") || parsed.onlyLanguages?.includes("Punjabi"))
    return { occasion: byId("punjabi"), matched: true, parsed };
  if (parsed.genres?.includes("Sufi")) return { occasion: byId("sufi"), matched: true, parsed };
  if (parsed.artists?.length) {
    // Artist-only brief: search whole catalogue for that artist.
    const hits = catalogueArtistSearch(parsed.artists);
    if (hits.length) return { occasion: { id: "artist", label: `Artist: ${parsed.artists.join(", ")}`,
      arc: "build-peak", mood: "Feel-good", mode: "Party" }, matched: true, parsed, artistHits: hits };
  }
  return { occasion: byId("party"), matched: false, parsed };
}

export function catalogueSongs(occasionId) {
  return (YT_CATALOGUE[occasionId] || []).map(s => ({ ...s }));
}

export function catalogueArtistSearch(artists = []) {
  const needles = artists.map(a => a.toLowerCase()).filter(Boolean);
  if (!needles.length) return [];
  const all = Object.values(YT_CATALOGUE).flat();
  const seen = new Set();
  return all.filter(s => {
    if (seen.has(s.id)) return false;
    const hay = `${s.title} ${s.artist}`.toLowerCase();
    const hit = needles.some(n => hay.includes(n) || hay.includes(n.split(" ")[0]));
    if (hit) seen.add(s.id);
    return hit;
  });
}

// Deterministic shuffle so "AI pick again" (new seed) re-picks while
// the same seed reproduces the same set (testable).
function seededShuffle(items, seed) {
  const arr = [...items];
  let h = 2166136261;
  const rand = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; };
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Target energy (1..5) at position p (0..1) for an arc shape.
export function arcTargetEnergy(arc, p) {
  switch (arc) {
    case "soft-peak": return 2 + 3 * Math.pow(p, 1.3);      // haldi/mehendi: gentle open → dance peak
    case "build-peak": return 3 + 2 * Math.pow(p, 1.2);
    case "peak": return 4.4 + 0.6 * p;                      // baraat/gym/punjabi: full power
    case "flat-soft": return 1.6 + 0.5 * Math.sin(p * Math.PI); // romantic/sufi
    case "wave": return 3.2 + 1.3 * Math.sin(p * Math.PI * 2);
    default: return 3 + 2 * p;
  }
}

// Order songs along the arc: greedy nearest-energy match, seeded
// tie-breaking so re-picks feel fresh but the shape holds.
export function orderByArc(songs, arc, seed = 1) {
  const n = songs.length;
  if (n <= 1) return [...songs];
  const shuffled = seededShuffle(songs, seed);
  const targets = shuffled.map((_, i) => arcTargetEnergy(arc, i / (n - 1)));
  // Optimal song->slot assignment (DP over subsets, n<=~15) minimising
  // |energy - arc target|, with a tiny seeded jitter so re-picks vary
  // among near-equal fits while the arc shape always holds.
  const jitter = shuffled.map((_, i) => seededShuffle([0.01, 0.02, 0.03, 0.04], `${seed}:${i}`)[0]);
  const cost = (songIdx, slot) =>
    Math.abs((shuffled[songIdx].energy || 3) - targets[slot]) + jitter[songIdx] * ((songIdx + slot) % 3);
  const size = 1 << n;
  const dp = new Array(size).fill(Infinity);
  const parent = new Array(size).fill(-1);
  dp[0] = 0;
  for (let mask = 0; mask < size; mask++) {
    const slot = [...Array(n).keys()].filter(i => mask & (1 << i)).length;
    if (slot >= n || dp[mask] === Infinity) continue;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) continue;
      const next = mask | (1 << i);
      const c = dp[mask] + cost(i, slot);
      if (c < dp[next]) { dp[next] = c; parent[next] = i; }
    }
  }
  const out = new Array(n);
  let mask = size - 1;
  for (let slot = n - 1; slot >= 0; slot--) {
    const i = parent[mask];
    out[slot] = shuffled[i];
    mask ^= (1 << i);
  }
  return out;
}

export function catalogueTrack(song, occasionLabel) {
  const t = ytTrack(song.id, song.title, song.duration || 0);
  return { ...t, artist: song.artist || "YouTube", energy: song.energy || 3,
    occasion: occasionLabel || null,
    thumbnail: `https://i.ytimg.com/vi/${song.id}/hqdefault.jpg` };
}

// The AI pick: brief -> occasion -> arc-ordered queue of ytTracks.
// Artist mentions filter/boost within the occasion where possible.
export function pickYtSet(text = "", { seed = 1, count = 12 } = {}) {
  const { occasion, matched, parsed, artistHits } = detectYtOccasion(text);
  let songs = artistHits?.length ? [...artistHits] : catalogueSongs(occasion.id);
  let artistNote = null;
  if (parsed.artists?.length && !artistHits?.length) {
    const inOccasion = songs.filter(s => parsed.artists.some(a =>
      `${s.title} ${s.artist}`.toLowerCase().includes(a.toLowerCase().split(" ")[0])));
    if (inOccasion.length) {
      songs = [...inOccasion, ...songs.filter(s => !inOccasion.includes(s))];
      artistNote = `${inOccasion.length} ${parsed.artists.join("/")} song${inOccasion.length > 1 ? "s" : ""} from the ${occasion.label} catalogue first.`;
    } else {
      const anywhere = catalogueArtistSearch(parsed.artists);
      if (anywhere.length) {
        songs = [...anywhere, ...songs];
        artistNote = `No ${parsed.artists.join("/")} in ${occasion.label} — pulled ${anywhere.length} from other sets first.`;
      } else {
        artistNote = `No ${parsed.artists.join("/")} songs in my catalogue yet — here's the closest ${occasion.label} set. Paste a link below to add them.`;
      }
    }
  }
  const ordered = orderByArc(songs.slice(0, Math.max(count, songs.length)), occasion.arc, seed)
    .slice(0, count);
  const tracks = dedupeYtQueue(ordered.map(s => catalogueTrack(s, occasion.label)));
  const chips = [occasion.label,
    ...(parsed.chips || []).filter(c => c.toLowerCase() !== occasion.label.toLowerCase())].slice(0, 6);
  return {
    occasion, matched, parsed, tracks, chips, artistNote,
    note: matched
      ? `AI picked ${tracks.length} ${occasion.label} songs from YouTube — soft start, dance peak. Tap any song to play it next, or shuffle for a fresh pick.`
      : `Couldn't place that vibe exactly — closest set is ${occasion.label}. Try "haldi", "mehendi", "sangeet", "baraat", "romantic", "90s", "Punjabi party"… or paste your own playlist below.`
  };
}

export function catalogueStats() {
  return Object.fromEntries(YT_OCCASIONS.map(o => [o.id, (YT_CATALOGUE[o.id] || []).length]));
}
