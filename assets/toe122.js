/* =============================================================================
 * TOE122 (round 122) — THE FORCES AS THEY WERE ORGANISED.
 * =============================================================================
 *
 * The owner: "Organization of your force in the picking of units at the
 * begining of a battle should be historically accurate."
 *
 * What the battle setup (assets/battlesetup.js) offers is a FORMATION — a rifle
 * company of a given army and year, a tank company, a parachute company — built
 * the way the army's own establishment table built it: its headquarters, its
 * platoons with their leaders and squads, its weapons platoon, and what the
 * battalion and the division could lend it, in the numbers that existed.
 *
 *   FORMATIONS   the companies, each with the table it is from (`table`), its
 *                paper strength (`paper`) and that of each part. A part's
 *                squads are templates of assets/squads.js. Men the table counts
 *                and no battle sees (cooks, clerks, drivers with the trains)
 *                are the difference between the two, and `rear` says who.
 *                `sure: 'secondary'` marks one I could not check against the
 *                table itself; `lacks` names a weapon the game does not have.
 *   ATTACH       what could be lent: from the battalion, the regiment, the
 *                division, the corps, with the real limit on each.
 *   WINDOWS      when every vehicle, gun and small arm was in the field, by
 *                front where that matters.
 *
 * Everything here is planning and data: no THREE, no DOM, no random numbers.
 * tools/test_round122_toe.js runs it in node against the cited figures.
 * Sources and what could not be verified: .claude/wip122/toe/NOTES.md.
 *
 * CONTRACT (the other round-122 modules build on these):
 *   Toe122.groups(game, T) -> [{ id, name, arm, formation, squads: [Squad] }]
 *       the side's platoons, sections and teams, the way it is commanded. Any
 *       squad nobody has organised (a stock map's) is organised first. Only a
 *       real platoon is called one: a lone patrol is a patrol.
 *   Every squad: sq.platoon (index), sq.platoonName, sq.formationName, sq.uid.
 *       (`sq.formation` is the movement shape, 'wedge' or 'line': not ours.)
 *   arm is one of ARMS below.
 * ========================================================================== */
(function () {
  'use strict';

  var ARMS = ['hq', 'infantry', 'engineers', 'weapons', 'at', 'armour', 'recon', 'artillery', 'transport'];

  function TPL() { return (window.Squads && window.Squads.TEMPLATES) || {}; }

  // the British vehicles and guns whose ids carry no army (the setup's own rule reads them as American)
  var UK_TYPES = /^(firefly|achilles|crocodile|churchill|cromwell|avre|crab|daimler|wasp|kangaroo|sexton|carrier|qf6pdr|qf17pdr|qf25pdr)$/;
  /** The army of a unit id — the battle setup's own rule where it is loaded. */
  function armyOf(type) {
    var B = window.BattleSetup;
    if (UK_TYPES.test(type)) return 'uk';
    if (B && B.armyOf) { try { var a = B.armyOf(type); if (a) return a; } catch (e) { /* before `use` */ } }
    var m = /^(us|uk|ger|sov|fr|it|jp)/.exec(String(type || ''));
    return m ? m[1] : null;
  }
  function nationOfSquads(sqs) {
    var c = {}, best = null, bn = 0;
    sqs.forEach(function (sq) {
      (sq.members || []).forEach(function (u) {
        if (!u.alive) return;
        var a = armyOf(u.type);
        if (a && (c[a] = (c[a] || 0) + 1) > bn) { bn = c[a]; best = a; }
      });
    });
    return best || 'us';
  }

  // ---------------------------------------------------------------------------
  // WHAT EACH ARMY CALLED ITS PARTS
  // ---------------------------------------------------------------------------
  // `infantry` and `squad` are numbered; the others are [one, a few, a platoon]
  // — a single bazooka team is a team, three guns are a platoon.
  function ord(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }
  var PART = {
    us: { infantry: function (n) { return ord(n) + ' Platoon'; }, squad: function (n) { return ord(n) + ' Squad'; }, lone: 'Rifle Squad', hq: 'Company HQ',
      weapons: ['Weapons Section', 'Weapons Section', 'Weapons Platoon'], mg: ['MG Team', 'MG Section', 'MG Platoon'], mortar: ['Mortar Team', 'Mortar Section', 'Mortar Platoon'],
      atteam: ['Bazooka Team', 'Bazooka Teams'], at: ['AT Gun', 'AT Section', 'Anti-Tank Platoon'], armour: ['Tank', 'Tank Section', 'Tank Platoon'],
      sniper: ['Sniper Team', 'Sniper Teams'], recon: ['Recon Patrol', 'Recon Section', 'Recon Platoon'], engineers: ['Engineer Squad', 'Engineer Section', 'Engineer Platoon'],
      artillery: ['Howitzer', 'Howitzer Section', 'Battery'], transport: ['Vehicle', 'Vehicles'], formation: 'Rifle Company', tanks: 'Tank Company' },
    uk: { infantry: function (n) { return 'No. ' + n + ' Platoon'; }, squad: function (n) { return 'No. ' + n + ' Section'; }, lone: 'Rifle Section', hq: 'Company HQ',
      weapons: ['Support Section', 'Support Section', 'Support Platoon'], mg: ['MMG Team', 'MMG Section', 'MMG Platoon'], mortar: ['Mortar Detachment', 'Mortar Section', 'Mortar Platoon'],
      atteam: ['PIAT Team', 'PIAT Teams'], at: ['AT Gun', 'AT Section', 'Anti-Tank Platoon'], armour: ['Tank', 'Tank Section', 'Tank Troop'],
      sniper: ['Sniper Pair', 'Snipers'], recon: ['Recce Patrol', 'Recce Section', 'Recce Troop'], engineers: ['RE Section', 'RE Section', 'RE Troop'],
      artillery: ['Field Gun', 'Gun Section', 'Troop RA'], transport: ['Carrier', 'Carriers'], formation: 'Rifle Company', tanks: 'Armoured Squadron' },
    ger: { infantry: function (n) { return n + '. Zug'; }, squad: function (n) { return n + '. Gruppe'; }, lone: 'Gruppe', hq: 'Kompanietrupp',
      weapons: ['Schwere Gruppe', 'Schwere Gruppe', 'Schwerer Zug'], mg: ['s.M.G.-Trupp', 's.M.G.-Gruppe', 's.M.G.-Zug'], mortar: ['Granatwerfertrupp', 'Granatwerfergruppe', 'Granatwerferzug'],
      atteam: ['Panzerjagdtrupp', 'Panzerjagdtrupps'], at: ['Pak', 'Pak-Halbzug', 'Pak-Zug'], armour: ['Panzer', 'Panzer-Halbzug', 'Panzerzug'],
      sniper: ['Scharfschützentrupp', 'Scharfschützen'], recon: ['Spähtrupp', 'Spähtrupps', 'Aufklärungszug'], engineers: ['Pioniergruppe', 'Pioniergruppen', 'Pionierzug'],
      artillery: ['Geschütz', 'Geschützzug', 'Batterie'], transport: ['Fahrzeug', 'Fahrzeuge'], formation: 'Grenadier-Kompanie', tanks: 'Panzer-Kompanie' },
    sov: { infantry: function (n) { return n + '-y Vzvod'; }, squad: function (n) { return n + '-ye Otd.'; }, lone: 'Strelkovoye Otd.', hq: 'Komroty',
      weapons: ['Ognevaya Gruppa', 'Ognevaya Gruppa', 'Ognevoy Vzvod'], mg: ['Pulemyotny Raschyot', 'Pulemyotnoye Otd.', 'Pulemyotny Vzvod'], mortar: ['Minomyotny Raschyot', 'Minomyotnoye Otd.', 'Minomyotny Vzvod'],
      atteam: ['Raschyot PTR', 'Otdeleniye PTR'], at: ['Orudiye', 'Orudiya', 'Protivotankovy Vzvod'], armour: ['Tank', 'Tankovaya Para', 'Tankovy Vzvod'],
      sniper: ['Snayperskaya Para', 'Snaypery'], recon: ['Razvedchiki', 'Razvedchiki', 'Razvedvzvod'], engineers: ['Sapyornoye Otd.', 'Sapyory', 'Sapyorny Vzvod'],
      artillery: ['Ustanovka', 'Ustanovki', 'Batareya'], transport: ['Mashina', 'Mashiny'], formation: 'Strelkovaya Rota', tanks: 'Tankovaya Rota' },
    fr: { infantry: function (n) { return n + (n === 1 ? 're' : 'e') + ' Section'; }, squad: function (n) { return n + (n === 1 ? 'er' : 'e') + ' Groupe'; }, lone: 'Groupe de combat', hq: 'Commandement',
      weapons: ['Groupe d’appui', 'Groupe d’appui', 'Section d’engins'], mg: ['Mitrailleuse', 'Groupe de mitrailleuses', 'Section de mitrailleuses'], mortar: ['Mortier', 'Groupe de mortiers', 'Section de mortiers'],
      atteam: ['Équipe antichar', 'Équipes antichar'], at: ['Pièce antichar', 'Groupe antichar', 'Section antichar'], armour: ['Char', 'Patrouille de chars', 'Section de chars'],
      sniper: ['Tireurs d’élite', 'Tireurs d’élite'], recon: ['Patrouille', 'Patrouilles', 'Peloton de reconnaissance'], engineers: ['Groupe du génie', 'Groupes du génie', 'Section du génie'],
      artillery: ['Pièce', 'Pièces', 'Batterie'], transport: ['Véhicule', 'Véhicules'], formation: 'Compagnie de voltigeurs', tanks: 'Compagnie de chars' },
    it: { infantry: function (n) { return n + '° Plotone'; }, squad: function (n) { return n + 'ª Squadra'; }, lone: 'Squadra', hq: 'Comando di Compagnia',
      weapons: ['Squadra armi', 'Squadra armi', 'Plotone armi'], mg: ['Mitragliatrice', 'Squadra mitragliatrici', 'Plotone mitragliatrici'], mortar: ['Mortaio', 'Squadra mortai', 'Plotone mortai'],
      atteam: ['Squadra controcarro', 'Squadre controcarro'], at: ['Pezzo', 'Sezione controcarro', 'Plotone controcarro'], armour: ['Carro', 'Pattuglia carri', 'Plotone carri'],
      sniper: ['Tiratori', 'Tiratori'], recon: ['Esploratori', 'Esploratori', 'Plotone esploratori'], engineers: ['Squadra guastatori', 'Squadre guastatori', 'Plotone guastatori'],
      artillery: ['Pezzo', 'Sezione', 'Batteria'], transport: ['Automezzo', 'Automezzi'], formation: 'Compagnia fucilieri', tanks: 'Compagnia carri' },
    jp: { infantry: function (n) { return 'Dai-' + n + ' Shōtai'; }, squad: function (n) { return 'Dai-' + n + ' Buntai'; }, lone: 'Hohei Buntai', hq: 'Chūtai Honbu',
      weapons: ['Jūki Han', 'Jūki Han', 'Jūki Shōtai'], mg: ['Kikanjū Buntai', 'Kikanjū Buntai', 'Kikanjū Shōtai'], mortar: ['Tekidantō Buntai', 'Tekidantō Buntai', 'Tekidantō Shōtai'],
      atteam: ['Nikuhaku-han', 'Nikuhaku-han'], at: ['Sokushahō', 'Sokushahō', 'Sokushahō Shōtai'], armour: ['Sensha', 'Sensha Buntai', 'Sensha Shōtai'],
      sniper: ['Sogekihei', 'Sogekihei'], recon: ['Sekkō', 'Sekkō', 'Sekkō'], engineers: ['Kōhei Buntai', 'Kōhei Buntai', 'Kōhei Shōtai'],
      artillery: ['Taihō', 'Taihō', 'Hōhei Chūtai'], transport: ['Jidōsha', 'Jidōsha'], formation: 'Hohei Chūtai', tanks: 'Sensha Chūtai' },
  };
  /** What a group is called: `kind` one of the keys above, `n` its number for
   *  a platoon of foot, or how many guns, tanks or teams it has. */
  function partName(nation, kind, n) {
    var P = PART[nation] || PART.us, x = P[kind] || PART.us[kind] || 'Attached';
    if (typeof x === 'function') return x(n || 1);
    if (typeof x === 'string') return x;
    return x[Math.min(x.length - 1, (n || 1) >= 3 ? 2 : (n || 1) - 1)];
  }

  // ===========================================================================
  // THE CALENDAR — when a thing was in the field
  // ===========================================================================
  // Dates are numbers, yyyymmdd. A window is [from, to, {front: from, …}, only]:
  // `to` 0 is "to the end"; a front of its own overrides `from` there; `only`
  // is the list of fronts it ever reached. 0 for the whole window: it never
  // saw a battle (a prototype, a paper design).
  var MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  function parseDate(s) {
    if (typeof s === 'number') return s > 19000000 ? s : null;
    var m = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(String(s || '')), k = m && MONTHS[m[2].toLowerCase()];
    return k ? +m[3] * 10000 + k * 100 + +m[1] : null;
  }
  function monthName(d) { var n = Object.keys(MONTHS)[Math.floor(d / 100) % 100 - 1] || ''; return n.charAt(0).toUpperCase() + n.slice(1); }
  function dateText(d) { return d ? d % 100 + ' ' + monthName(d) + ' ' + Math.floor(d / 10000) : ''; }
  function monthText(d) { return d ? monthName(d) + ' ' + Math.floor(d / 10000) : ''; }
  var FRONTS = { west: 'North-West Europe', east: 'the Eastern Front', italy: 'Italy', africa: 'North Africa', pacific: 'the Pacific', france40: 'France 1940', mongolia: 'Mongolia' };
  // Fields that carry no date of their own: the battle they are named for.
  // The ones that name none (a steppe, a river line) have no date and no limits.
  var UNDATED = {
    'Stalingrad Factory': [19421020, 'east'], 'Ardennes Forest': [19441220, 'west'], 'El Alamein': [19421024, 'africa'],
    'Carentan Causeway': [19440611, 'west'], 'Seelow Heights': [19450416, 'east'], 'Kursk Steppe': [19430710, 'east'],
    'Normandy Ridge': [19440720, 'west'], 'Winter Crossroads': [19441222, 'west'], 'Bocage': [19440710, 'west'], 'Village': [19440715, 'west'],
    'Khalkhin Gol': [19390820, 'mongolia'], 'Ponyri Station': [19430708, 'east'], 'The Sangro Ford': [19431002, 'italy'], 'Vierzon Crossroads': [19440822, 'west'],
  };
  /** The day and the front of a map: its own (`hist122.date`, `brief.date`),
   *  or what its name and era say. { date: yyyymmdd | null, front, text }. */
  function whenOf(map) {
    var h = map && map.hist122, b = map && map.brief, u = map && UNDATED[map.name];
    var date = parseDate(h && h.date) || parseDate(b && b.date) || (u ? u[0] : null), era = String((map && map.era) || '');
    var front = (h && h.front) || (map && map.front) || (u ? u[1] : null);
    if (!front) {
      front = /Pacific/.test(era) ? 'pacific' : /Desert/.test(era) ? 'africa' : /Italy/.test(era) ? 'italy' : /France 1940/.test(era) ? 'france40'
        : /Eastern/.test(era) ? 'east' : /Normandy|Market|Ardennes|Germany/.test(era) ? 'west' : null;
    }
    if (!date && /Normandy 1944/.test(era)) date = 19440715;
    if (!front && date) front = date < 19400701 ? 'france40' : 'west';
    var out = { date: date, front: front, text: date ? dateText(date) : 'no date' }, there = (h && h.forces) || {}, T, k;
    for (T in there) for (k in ((there[T] && there[T].att) || {})) if (ATTACH[k] && ATTACH[k].school) (out.lent = out.lent || []).push(k);      // lent to this battle and to no other
    return out;
  }

  var W = {}, NEVER = 0;
  function win(ids, from, to, fronts, only) { ids.split(' ').forEach(function (id) { W[id] = from ? [from, to || 0, fronts || null, only || null] : NEVER; }); }
  // --- never in a battle: prototypes, trials, drawings -----------------------
  win('gerpanther2 gere50 gere75 gere100 germaus gerloewe gertigerp sovsmk sovsu100y sovt43 sovt44 sovkv13 sovkv220 sovkv3 sovkv5 sovis3 sovisu1522', 0);
  win('gerdickermax gersturer', 19410622, 19430201, null, ['east']);   // two trial guns that did fight
  // --- United States ---------------------------------------------------------
  win('usrifle ussmg usbar us30cal fiftycal us57rcl us60mm usmortar usofficer usfo usscout usmedic usengineer sniper', 19411207);
  win('usjeep ustruck us105 us37mm usm3gmc usm3a1sc', 19411207);
  win('uscarbine bazooka uspara usranger', 19421108, 0, { pacific: 19421001 });
  win('usmarine', 19420807, 0, null, ['pacific']);
  win('usgrease', 19440101);
  win('usflame', 19430101, 0, { pacific: 19421208 });
  win('stuart', 19411118);
  win('m3lee', 19420527, 19430531, { pacific: 19431120 });
  win('sherman', 19421023, 0, { italy: 19430709, west: 19440606, pacific: 19431120, east: 19430101 });
  win('ushalftrack usm15 m7priest', 19421023, 0, { italy: 19430709, west: 19440606, pacific: 19440101 });
  win('us57mm', 19430709, 0, { west: 19440606 });
  win('us3inch', 19430901, 0, { west: 19440606 }, ['italy', 'west']);
  win('arty155 uslongtom usmortar42', 19430101, 0, { west: 19440606, italy: 19430709 });
  win('usm8hmc', 19430909, 0, { west: 19440606, pacific: 19440615 });
  win('m10', 19430323, 0, { italy: 19430909, west: 19440606, pacific: 19440915 });
  win('m8 usm20', 19440101, 0, { west: 19440606, pacific: 19441020 });
  win('m16aa', 19440101, 0, { west: 19440606 }, ['italy', 'west']);
  win('hellcat', 19440718, 0, { italy: 19440523, pacific: 19450401 });
  win('sherman76', 19440725, 0, { italy: 19440801, east: 19440901 }, ['west', 'italy', 'east']);
  win('sherman105', 19440710, 0, { italy: 19440801, pacific: 19450219 });
  win('m12gmc', 19440701, 0, null, ['west']);
  win('jumbo', 19441001, 0, null, ['west']);
  win('usm36', 19441006, 0, null, ['west']);
  win('uscalliope', 19441201, 0, null, ['west', 'italy']);
  win('usm24', 19441220, 0, { italy: 19450301 }, ['west', 'italy']);
  win('usm4a3e8', 19441222, 0, null, ['west']);
  win('pershing', 19450225, 0, null, ['west']);
  win('ust26e4', 19450315, 0, null, ['west']);
  win('uszippo', 19450219, 0, null, ['pacific']);
  win('uslvta4 lvt4', 19440615, 0, { west: 19441101 });
  win('ddsherman', 19440606, 0, null, ['west']);
  // --- Britain and the Commonwealth -------------------------------------------
  win('ukrifle ukbren ukofficer uksapper ukvickers ukmortar3 ukramc carrier ukbofors qf25pdr', 19390901);
  win('uk2pdr', 19390901, 19430331);
  win('uksten', 19420601);
  win('ukcommando', 19400624);
  win('ukpara', 19420227);
  win('ukcanadian', 19420819, 0, { italy: 19430710, west: 19440606 });
  win('ukpolish', 19390901);
  win('ukpiat', 19430710, 0, { west: 19440606 });
  win('ukmatilda', 19400521, 19420731, { africa: 19401209, east: 19411101 });
  win('ukvalentine', 19411118, 19430531, null, ['africa', 'east']);
  win('ukcrusader', 19410615, 19430531, null, ['africa']);
  win('ukgrant', 19420526, 19430531, null, ['africa']);
  win('qf6pdr', 19420526, 0, { italy: 19430710, west: 19440606 });
  win('daimler ukdingo ukjeep', 19420601, 0, { italy: 19430710, west: 19440606 });
  win('ukhumber', 19420701, 0, { italy: 19430710, west: 19440606 });
  win('uk55in', 19420501);
  win('uksherman ukpriest ukbishop', 19421023, 0, { italy: 19430710, west: 19440606 });
  win('ukchurchill3', 19420819, 0, { africa: 19421023, west: 19440606 });
  win('qf17pdr', 19430215, 0, { italy: 19430903, west: 19440606 });
  win('ukstaghound', 19430903, 0, { west: 19440606 });
  win('ukm10', 19440101, 0, { west: 19440606 }, ['italy', 'west']);
  win('cromwell churchill crocodile avre crab sexton ukstuart ukhalftrack achilles', 19440606, 0, null, ['west', 'italy']);
  win('firefly', 19440606, 0, { italy: 19441101 }, ['west', 'italy']);
  win('ukcentaur', 19440606, 19440624, null, ['west']);
  win('uktetrarch', 19420505, 19441231, { west: 19440606 }, ['west', 'africa']);
  win('wasp ukchallenger', 19440801, 0, { italy: 19441001 }, ['west', 'italy']);
  win('kangaroo', 19440808, 0, { italy: 19450409 }, ['west', 'italy']);
  win('ukarcher', 19441015, 0, { italy: 19450401 }, ['west', 'italy']);
  win('uklocust', 19450324, 0, null, ['west']);
  win('ukcomet', 19450329, 0, null, ['west']);
  // --- France -----------------------------------------------------------------
  win('frrifle frfm2429 frhotch frofficer frbrancard frmortar81 frmortar60 fr75 fr155gpf fralpin frlegion frtirailleur', 19390901);
  win('frcanon25 frcanon47', 19390901, 19430531);
  win('frsomua frb1bis frh39 frr35 frh35 frfcm36 framr35 frd2 frpanhard frlaffly frue frlorraine fr105l36', 19390901, 19400625, null, ['france40']);
  win('frmaquis', 19430601, 19440930, null, ['west']);
  win('fr105 frbazooka frm3a1sc', 19431201, 0, { west: 19440801 }, ['italy', 'west']);
  win('frm10', 19440512, 0, { west: 19440801 }, ['italy', 'west']);
  win('frm4a2 frm5a1 frm8 frm8hmc frm7 frhalftrack frjeep frtruck frm20', 19440801, 0, null, ['west']);
  // --- Germany ----------------------------------------------------------------
  win('gergren germp40 mg34 gerofficer gersani gerfj gerss gergebirg gerengineer gerflame gerscout gersniper germortar leig18 sig33 lefh18 flak88 gertruck gerhalftrack sdkfz222 gervolks', 19390901);
  win('flak38', 19400510);
  win('gerpz1 gerpz35t', 19390901, 19411231);
  win('gerpz2', 19390901, 19430630);
  win('gerpz38t', 19390901, 19420630);
  win('gerpz4e', 19390901, 19430531);
  win('gerpz3f', 19400510, 19420630);
  win('gerstugb', 19400510, 19421231);
  win('gerbison gerpzjg1', 19400510, 19421231);
  win('gerflakpz1', 19410622, 19421231, null, ['east']);
  win('gerpak38', 19410406);
  win('nebelwerfer', 19410622);
  win('panzer3', 19411201, 19440331);
  win('pak75', 19411101, 0, { africa: 19420526 });
  win('marder', 19420501);
  win('stummel goliath', 19420601);
  win('panzer4', 19420610);
  win('stug', 19420410);
  win('germarder2', 19420701, 0, null, ['east', 'west', 'italy']);
  win('mg42', 19420526);
  win('tiger', 19420829, 0, { africa: 19421201, italy: 19430710, west: 19440606 });
  win('gerstuh42', 19430101);
  win('wespe gerhummel nashorn brummbar gergrille', 19430705, 0, { italy: 19430901, west: 19440606 });
  win('panther', 19430705, 0, { italy: 19440201, west: 19440606 });
  win('gerelefant', 19430705, 0, { italy: 19440201 }, ['east', 'italy']);
  win('gerost', 19430901);
  win('gerstg44', 19431001, 0, { west: 19440901, italy: 19440901 });
  win('panzerfaust schreck', 19431001);
  win('pak43', 19431201);
  win('gerstug4', 19440101);
  win('puma', 19440301, 0, { west: 19440606 });
  win('geraufkl38t gerflakpz38t', 19440401);
  win('hetzer', 19440710, 0, { west: 19440901 });
  win('kingtiger', 19440812, 0, { west: 19440718 }, ['west', 'east']);
  win('wirbelwind', 19440801);
  win('jagdpanther', 19440730, 0, { east: 19450101 }, ['west', 'east']);
  win('jagdpz4', 19440806);
  win('gersturmtiger', 19440813, 0, null, ['west', 'east']);
  win('gerostwind', 19440901);
  win('gerjagdtiger', 19450201, 0, null, ['west', 'east']);
  // --- Soviet Union -----------------------------------------------------------
  win('sovrifle sovppsh sovdp28 maxim sovofficer sovsanin sovsniper sovsapper sovmortar sov45mm', 19390501);
  win('sovt26 sovbt2 sovbt5 sovbt7', 19390501, 19421231);
  win('sovt28 sovt35', 19390901, 19411231);
  win('sovkv2', 19400211, 19411231);
  win('kv1', 19400211, 19431231);
  win('t3476', 19410622);
  win('sovt40 sovt50', 19410622, 19421231);
  win('katyusha', 19410714);
  win('sovt60', 19410901, 19440131);
  win('sovptrd', 19411116);
  win('zis3', 19420501);
  win('sovt70', 19420626);
  win('sovkv1s', 19420801, 19441231);
  win('sovsu122', 19430114, 19441231);
  win('su76', 19430201);
  win('sovsu152', 19430705);
  win('sovsu85', 19430901);
  win('sovkv85', 19431101, 19441231);
  win('isu152 sovis1', 19440115);
  win('is2', 19440215);
  win('t3485', 19440301);
  win('sovisu122', 19440401);
  win('sovisu122s', 19440901);
  win('su100', 19450106);
  // --- Italy ------------------------------------------------------------------
  win('itfante itbreda30 itbreda37 itbersag itofficer itportaf itcannone47', 19400610, 19430908);
  win('itm1340', 19401209, 19430513);
  win('itsemovente', 19420526, 19430908);
  // --- Japan ------------------------------------------------------------------
  win('jprifle jptype99 jptype92 jpknee jpsnlf jpofficer jpeisei jpchiha', 19390511, 0, null, ['pacific', 'mongolia']);
  win('jpshinhoto jptype1at', 19420410, 0, null, ['pacific']);
  win('jplunge', 19441020, 0, null, ['pacific']);

  // Squads younger than their men: the Volksgrenadier's rifleman is the
  // reservist of any year, the Volksgrenadier squad is the autumn of 1944.
  var TW = {
    ger_volks: [19440901, 0], ger_reserve: [19430101, 0], ger_stg: [19440901, 0], ger_faust: [19431001, 0], ger_vg_mg: [19440901, 0],
    ger_vsturm: [19441018, 0], sov_penal: [19420728, 0], sov_guards: [19410918, 0], sov_smg: [19410712, 0], us_rifle44: [19440630, 0],
    us_marine42: [19420807, 19430415], us_marine_bar42: [19420807, 19430415], us_marine43: [19430415, 19440331], us_marine44: [19440112, 0], us_marine: [19430415, 0],
    br_section40: [19390901, 19420630], br_hq40: [19390901, 19420630], br_airland: [19430710, 0], br_cdo44: [19420601, 0], fr_groupe44: [19430901, 0], fr_groupe40: [19390901, 19400625],
    ger_gruppe44: [19431001, 0], ger_gruppe40: [19390901, 19430930], ger_gruppe42: [19420526, 19431231], ger_smg34: [19390901, 19430630], ger_fj40: [19400409, 19430630],
    sov_otd41: [19390501, 19421209], sov_otdh: [19421210, 0], sov_plhq: [19421210, 0],
  };
  // The batteries off the map: who had them, and from when (by front). An army
  // not named never did: no American battalion had a 120 mm mortar.
  var FIRE = {
    fs_mortar120: { sov: [19390501, 0], ger: [19430101, 0] },
    fs_rocket: { sov: [19410714, 0], ger: [19410622, 0], us: [19440701, 0], uk: [19441101, 0] },
    fs_airstrike: { us: [19421108, 0], uk: [19411118, 0], fr: [19431201, 0] },
    fs_napalm: { us: [19440717, 0, { pacific: 19440201 }], uk: [19440717, 0], fr: [19440801, 0] },
    // the warships' reach: the beachheads, and Normandy until the front left the coast behind
    fs_naval: { us: [19420807, 0, null, ['africa', 'italy', 'pacific', 'west']], uk: [19400521, 0, null, ['france40', 'africa', 'italy', 'west']], fr: [19440801, 19440801] },
  };
  /** Could any of these armies call on battery `k` that day? */
  function fireOk(k, nats, date, front) {
    var by = FIRE[k];
    if (!by) return true;
    if (k === 'fs_naval' && front === 'west' && date && date > 19440731) return false;
    return nats.some(function (n) { return by[n] && inWindow(by[n], date, front); });
  }
  function windowOfType(type) { return W[type]; }
  function inWindow(w, date, front) {
    if (w === undefined) return true;             // a unit nobody dated (Forge, custom) has no limits
    if (w === NEVER) return false;
    if (w[3] && front && w[3].indexOf(front) < 0) return false;
    if (!date) return true;
    var from = w[2] && front && w[2][front] ? w[2][front] : w[0];
    return date >= from && (!w[1] || date <= w[1]);
  }
  /** Was this template in the field on that day, on that front? */
  function existed(tmplId, date, front) {
    var t = TPL()[tmplId], tw = TW[tmplId];
    if (!t) return false;
    if (tw && !inWindow(tw, date, front)) return false;
    for (var i = 0; i < t.men.length; i++) if (!inWindow(W[t.men[i]], date, front)) return false;
    return true;
  }
  /** Why not, in a few words: "from July 1944", "never in a battle". */
  function whyNot(tmplId, date, front) {
    var t = TPL()[tmplId];
    if (!t) return '';
    var ws = (TW[tmplId] ? [TW[tmplId]] : []).concat(t.men.map(function (m) { return W[m]; }));
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      if (w === undefined || inWindow(w, date, front)) continue;
      if (w === NEVER) return 'never in a battle';
      if (w[3] && front && w[3].indexOf(front) < 0) return 'not on this front';
      var from = w[2] && front && w[2][front] ? w[2][front] : w[0];
      return date < from ? 'from ' + monthText(from) : 'to ' + monthText(w[1]);
    }
    return '';
  }

  // ===========================================================================
  // THE FORMATIONS
  // ===========================================================================
  // An element of a part is [template, how many, { name, of, plus, from, ride }]:
  //   ['us_rifle42', 3]                    three squads
  //   ['@', 1, { of: 3, name: 'Heavy Section' }]   one squad of three of the
  //                                         formation's tanks (its `tanks` list)
  //   ['us_halftrack', 1, { of: 5, ride: 1 }]      five vehicles as one squad;
  //                                         what they ride in can stay behind
  var FORMATIONS = {}, ORDER_F = [];
  function F(id, o) { o.id = id; FORMATIONS[id] = o; ORDER_F.push(id); }
  function P(name, arm, paper, els) { return { name: name, arm: arm, paper: paper, els: els }; }
  function each(ns, fn) { return ns.map(fn); }
  function three(nat, paper, els, from) {
    return each([0, 1, 2], function (i) { return P(partName(nat, 'infantry', (from || 1) + i), 'infantry', paper, typeof els === 'function' ? els(i) : els); });
  }
  function troops(name, n, paper, els) {
    var out = [];
    for (var i = 1; i <= n; i++) out.push(P(name(i), 'armour', paper, els));
    return out;
  }
  var US_PLT = function (i) { return ord(i) + ' Platoon'; }, UK_TRP = function (i) { return 'No. ' + i + ' Troop'; }, GER_ZUG = function (i) { return i + '. Zug'; };
  var PAIR3 = [['@', 1, { of: 2, name: 'Light Section' }], ['@', 1, { of: 3, name: 'Heavy Section' }]];
  var HALB5 = [['@', 1, { of: 2, name: '1. Halbzug' }], ['@', 1, { of: 3, name: '2. Halbzug' }]], HALB4 = [['@', 2, { of: 2, name: 'Halbzug' }]];
  function recon(parts) { parts.forEach(function (p) { p.arm = 'recon'; }); return parts; }

  // ---- United States --------------------------------------------------------
  F('us_rifle_42', { nat: 'us', kind: 'infantry', name: 'Rifle Company', years: '1942–43', from: 19420401, to: 19430714, letter: 'B',
    table: 'T/O 7-17, 1 April 1942', paper: 198,
    line: 'Three rifle platoons of three twelve-man squads, one BAR to a squad, and a weapons platoon with the light machine guns and the 60 mm mortars. Companies A, B and C were the 1st Battalion’s.',
    rear: 'clerks, cooks, drivers and the men the table calls basics',
    parts: [P('Company HQ', 'hq', 21, [['us_hq', 1]])].concat(three('us', 46, [['us_plhq', 1], ['us_rifle42', 3]]),
      [P('Weapons Platoon', 'weapons', 39, [['us_mg30', 2, { name: 'LMG Squad' }], ['us_60mm', 3, { name: '60 mm Squad' }]])]) });
  F('us_rifle_43', { nat: 'us', kind: 'infantry', name: 'Rifle Company', years: '1943–44', from: 19430715, to: 19440629, letter: 'B',
    table: 'T/O&E 7-17, 15 July 1943 and 26 February 1944', paper: 193,
    line: 'The company that landed in Italy and Normandy: three rifle platoons of 41, a weapons platoon of 35, one BAR to a squad and the bazookas with the weapons platoon.',
    rear: 'clerks, cooks, drivers and basic privates',
    parts: [P('Company HQ', 'hq', 35, [['us_hq', 1]])].concat(three('us', 41, [['us_plhq', 1], ['us_rifle42', 3]]),
      [P('Weapons Platoon', 'weapons', 35, [['us_mg30', 2, { name: 'LMG Squad' }], ['us_60mm', 3, { name: '60 mm Squad' }], ['us_bazooka', 3]])]) });
  F('us_rifle_44', { nat: 'us', kind: 'infantry', name: 'Rifle Company', years: '1944–45', from: 19440630, to: 0, letter: 'B',
    table: 'T/O&E 7-17, 26 February 1944, with Change 1 of 30 June 1944', paper: 193,
    line: 'The same company once it was in the hedgerows: a pool of six sub-machine guns and six more BARs, here dealt to two squads of each platoon.',
    rear: 'clerks, cooks, drivers and basic privates',
    parts: [P('Company HQ', 'hq', 35, [['us_hq', 1]])].concat(three('us', 41, [['us_plhq', 1], ['us_rifle44', 2], ['us_rifle42', 1]]),
      [P('Weapons Platoon', 'weapons', 35, [['us_mg30', 2, { name: 'LMG Squad' }], ['us_60mm', 3, { name: '60 mm Squad' }], ['us_bazooka', 3]])]) });
  F('us_assault_44', { nat: 'us', kind: 'infantry', name: 'Assault Company', years: 'June 1944', from: 19440606, to: 19440606, front: 'west', letter: 'A',
    table: 'Provisional assault organisation, V Corps, spring 1944', paper: 185, sure: 'secondary',
    line: 'For the beaches the rifle company was broken up into landing-craft loads of an officer and twenty-nine men, each able to fight through a strongpoint alone: riflemen, BAR teams, wire cutters, bazookas, a mortar, a flamethrower and demolitions.',
    rear: 'the headquarters boat’s signallers',
    parts: [P('Company HQ', 'hq', 35, [['us_hq', 1]])].concat(each([1, 2, 3, 4, 5], function (i) {
      return P(ord(i) + ' Boat Section', 'infantry', 30, [['us_boat_rifle', 1, { name: 'Rifle & BAR teams' }], ['us_boat_breach', 1, { name: 'Wire & demolition' }], ['us_bazooka', 2], ['us_boat_mortar', 1, { name: '60 mm Team' }]]);
    })) });
  F('us_armd_43', { nat: 'us', kind: 'infantry', name: 'Armored Infantry Company', years: '1943–45', from: 19430915, to: 0, front: ['italy', 'west'], letter: 'B',
    table: 'T/O&E 7-27, 15 September 1943', paper: 251,
    line: 'The infantry of the armored division, in half-tracks: more machine guns and mortars than a rifle company, a bazooka in every squad, no BARs, and its own platoon of 57 mm guns.',
    rear: 'the kitchen, supply and maintenance sections and the half-track drivers',
    parts: [P('Company HQ', 'hq', 50, [['us_hq', 1]])].concat(three('us', 56, [['us_armd_hq', 1, { name: 'HQ & 1st Squad' }], ['us_armd_rifle', 2, { name: 'Rifle Squad', num: 2 }], ['us_armd_mortar', 1, { name: 'Mortar Squad' }], ['us_armd_lmg', 1, { name: 'LMG Squad' }],
      ['us_halftrack', 1, { of: 5, name: 'Half-tracks', ride: 1 }]]), [P('Anti-Tank Platoon', 'at', 33, [['us_57mm', 3, { name: '57 mm Squad' }]])]) });
  F('us_para_42', { nat: 'us', kind: 'airborne', name: 'Parachute Rifle Company', years: '1942–44', from: 19420217, to: 19440731, letter: 'E',
    table: 'T/O 7-37, 17 February 1942, with Changes 1 and 2', paper: 127,
    line: 'Three small platoons, two rifle squads and a 60 mm mortar squad in each, and a light machine gun in every squad.',
    rear: 'supply and clerks',
    parts: [P('Company HQ', 'hq', 19, [['us_para_hq', 1]])].concat(three('us', 36, [['us_para_plhq', 1], ['us_para44', 2], ['us_para_mortar', 1, { name: 'Mortar Squad' }]]),
      [P('Bazooka Teams', 'at', 0, [['us_bazooka', 2]])]) });
  F('us_para_44', { nat: 'us', kind: 'airborne', name: 'Parachute Rifle Company', years: '1944–45', from: 19440801, to: 0, letter: 'E',
    table: 'T/O&E 7-37, 1 August 1944', paper: 130,
    line: 'The company of Holland and Bastogne: three platoons of 36, two rifle squads and a mortar squad each, a light machine gun to a squad and four bazookas.',
    rear: 'supply, clerks and basic privates',
    parts: [P('Company HQ', 'hq', 22, [['us_para_hq', 1]])].concat(three('us', 36, [['us_para_plhq', 1], ['us_para44', 2], ['us_para_mortar', 1, { name: 'Mortar Squad' }]]),
      [P('Bazooka Teams', 'at', 0, [['us_bazooka', 4]])]) });
  F('us_ranger_44', { nat: 'us', kind: 'infantry', name: 'Ranger Company', years: '1943–45', from: 19430709, to: 0, front: ['italy', 'west'], letter: 'D',
    table: 'T/O&E 7-87, 29 February 1944', paper: 68, sure: 'secondary',
    line: 'A third of a rifle company’s size: two platoons, each of two assault sections and a 60 mm mortar section. Six companies made a battalion.',
    rear: 'nobody: every man of it fought',
    parts: [P('Company HQ', 'hq', 4, [['us_ranger_hq', 1, { name: 'Company HQ' }]])].concat(each([1, 2], function (i) {
      return P(ord(i) + ' Platoon', 'infantry', 32, [['us_plhq', 1], ['us_ranger44', 2, { name: 'Assault Section' }], ['us_60mm', 1, { name: 'Mortar Section' }]]);
    })) });
  F('us_marine_42', { nat: 'us', kind: 'infantry', name: 'Marine Rifle Company', years: '1942–43', from: 19420701, to: 19430414, front: 'pacific', letter: 'B',
    table: 'T/O D-series, 1 July 1942', paper: 183,
    line: 'The company of Guadalcanal: three platoons of three nine-man rifle squads and an eight-man BAR squad, and a small weapons platoon.',
    rear: 'the mess, supply and duty Marines',
    parts: [P('Company HQ', 'hq', 29, [['us_marine_hq', 1]])].concat(three('us', 42, [['us_marine_plhq', 1], ['us_marine42', 3], ['us_marine_bar42', 1, { name: 'BAR Squad' }]]),
      [P('Weapons Platoon', 'weapons', 28, [['us_marine_lmg', 2, { name: 'LMG Squad' }], ['us_marine_mortar', 2, { name: '60 mm Squad' }]])]) });
  F('us_marine_43', { nat: 'us', kind: 'infantry', name: 'Marine Rifle Company', years: '1943', from: 19430415, to: 19440111, front: 'pacific', letter: 'E',
    table: 'T/O E-series, 15 April 1943', paper: 196,
    line: 'The company of Tarawa: the BAR squad gone, a second BAR in every rifle squad of twelve, three light machine guns and three 60 mm mortars.',
    rear: 'the mess, supply and duty Marines',
    parts: [P('Company HQ', 'hq', 28, [['us_marine_hq', 1]])].concat(three('us', 43, [['us_marine_plhq', 1], ['us_marine43', 3]]),
      [P('Weapons Platoon', 'weapons', 39, [['us_marine_lmg', 3, { name: 'LMG Squad' }], ['us_marine_mortar', 3, { name: '60 mm Squad' }]])]) });
  F('us_marine_44', { nat: 'us', kind: 'infantry', name: 'Marine Rifle Company', years: '1944–45', from: 19440112, to: 0, front: 'pacific', letter: 'K',
    table: 'T/O F-series, 1944', paper: 235,
    line: 'The company of Peleliu and Iwo Jima: squads of thirteen in three fire teams, a BAR in each, and a machine gun platoon of its own.',
    rear: 'the mess, supply and duty Marines',
    parts: [P('Company HQ', 'hq', 33, [['us_marine_hq', 1]]), P('Mortar Section', 'weapons', 20, [['us_marine_mortar', 3, { name: '60 mm Squad' }]])].concat(three('us', 46, [['us_marine_plhq', 1], ['us_marine44', 3]]),
      [P('Machine Gun Platoon', 'weapons', 44, [['us_marine_lmg', 6, { name: 'MG Squad' }]])]) });
  F('us_eng_44', { nat: 'us', kind: 'engineers', name: 'Engineer Combat Company', years: '1942–45', from: 19420401, to: 0, letter: 'A',
    table: 'T/O&E 5-17, 13 March 1944', paper: 167,
    line: 'One company of the division’s engineer battalion went with each infantry regiment, usually a platoon to a battalion: charges, Bangalores, mine detectors, and rifles when there was nobody else.',
    rear: 'the bridge and equipment drivers, cooks and mechanics',
    parts: [P('Company HQ', 'hq', 35, [['us_hq', 1]])].concat(each([1, 2, 3], function (i) {
      return P(ord(i) + ' Platoon', 'engineers', 44, [['us_plhq', 1], ['us_engineer', 3], ['us_mg30', 1, { name: '.30 cal Team' }]]);
    })) });
  F('us_tank_44', { nat: 'us', kind: 'armour', name: 'Medium Tank Company', years: '1942–45', from: 19420301, to: 0, letter: 'C',
    tanks: [['M4 (75)', 'us_sherman', 'sherman'], ['M3 Lee', 'us_m3lee', 'm3lee'], ['M4A1 (76)', 'us_sherman76', 'sherman76'], ['M4A3E8', 'us_m4a3e8', 'usm4a3e8'], ['M26 Pershing', 'us_pershing', 'pershing']],
    table: 'T/O&E 17-27, 15 September 1943 and 18 November 1944', paper: 122,
    line: 'Seventeen tanks: three platoons of five and two at headquarters. A platoon fought as a light section of two and a heavy section of three.',
    rear: 'the maintenance and administration sections',
    parts: [P('Company HQ', 'armour', 47, [['@', 1, { of: 2, name: 'HQ tanks' }], ['us_sherman105', 1, { name: 'M4 (105)' }]])].concat(troops(US_PLT, 3, 25, PAIR3)) });
  F('us_light_44', { nat: 'us', kind: 'armour', name: 'Light Tank Company', years: '1942–45', from: 19420301, to: 0, letter: 'D', tanks: [['M5 Stuart', 'us_stuart', 'stuart'], ['M24 Chaffee', 'us_m24', 'usm24']],
    table: 'T/O&E 17-17, 15 September 1943', paper: 97, sure: 'secondary',
    line: 'Company D of a tank battalion: seventeen light tanks for screening, scouting and flank guard. By 1944 its 37 mm gun was no answer to German armour.',
    rear: 'the maintenance and administration sections',
    parts: [P('Company HQ', 'armour', 37, [['@', 1, { of: 2, name: 'HQ tanks' }]])].concat(troops(US_PLT, 3, 20, PAIR3)) });
  F('us_td_44', { nat: 'us', kind: 'armour', name: 'Tank Destroyer Company', years: '1943–45', from: 19430127, to: 0, letter: 'B', tanks: [['M10', 'us_m10', 'm10'], ['M18 Hellcat', 'us_hellcat', 'hellcat'], ['M36', 'us_m36', 'usm36'], ['M3 GMC', 'us_m3gmc', 'usm3gmc']],
    table: 'T/O&E 18-27, 15 March 1944', paper: 129,
    line: 'Twelve guns in three platoons of four, with armored cars to find the target. By 1944 its platoons were usually lent out to the infantry one by one.',
    rear: 'the headquarters, ammunition and recovery crews',
    parts: troops(US_PLT, 3, 32, [['@', 2, { of: 2, name: 'Gun Section' }], ['us_m20', 1, { of: 2, name: 'Armored cars' }]]) });
  F('us_cav_44', { nat: 'us', kind: 'recon', name: 'Cavalry Recon Troop', years: '1944–45', from: 19440101, to: 0, front: ['italy', 'west'], letter: 'A', tanks: [['M8 Greyhound', 'us_m8', 'm8']],
    table: 'T/O&E 2-27, 15 July 1943', paper: 155, sure: 'secondary',
    line: 'Three platoons, each an armored car section of three M8s and a scout section in jeeps with machine guns and 60 mm mortars.',
    rear: 'the headquarters, maintenance and mess',
    parts: recon(troops(US_PLT, 3, 29, [['@', 1, { of: 3, name: 'Armored cars' }], ['us_jeep', 1, { of: 3, name: 'Scout jeeps' }], ['us_recon', 2, { name: 'Scouts' }], ['us_60mm', 1, { name: '60 mm Team' }]])) });

  // ---- Britain and the Commonwealth -------------------------------------------
  F('uk_rifle_40', { nat: 'uk', kind: 'infantry', name: 'Rifle Company', years: '1939–42', from: 19390901, to: 19430331, letter: 'B',
    table: 'War establishment of an infantry battalion, 1938–41', paper: 124, sure: 'secondary', lacks: 'the platoons’ 2-inch mortars and Boys rifles',
    line: 'Three platoons of three ten-man sections, each built round its Bren. Companies were lettered A to D, their platoons numbered through the battalion.',
    rear: 'storemen, drivers and cooks',
    parts: [P('Company HQ', 'hq', 13, [['br_hq40', 1, { name: 'Company HQ' }]])].concat(three('uk', 37, [['br_plhq', 1], ['br_section40', 3]], 10)) });
  F('uk_rifle_44', { nat: 'uk', kind: 'infantry', name: 'Rifle Company', years: '1943–45', from: 19430401, to: 0, letter: 'B',
    table: 'War Establishment II/233/3, from April 1943', paper: 127, lacks: 'the platoons’ 2-inch mortars',
    line: 'Three platoons of 37, each of three ten-man sections with a Bren, and three PIATs with company headquarters for the platoons to draw.',
    rear: 'the company’s storemen, drivers and batmen',
    parts: [P('Company HQ', 'hq', 16, [['br_hq', 1]])].concat(three('uk', 37, [['br_plhq', 1], ['br_section', 3], ['br_piat', 1, { name: 'PIAT' }]], 10)) });
  F('uk_can_44', { nat: 'uk', kind: 'infantry', name: 'Canadian Rifle Company', years: '1943–45', from: 19430710, to: 0, front: ['italy', 'west'], letter: 'C',
    table: 'War Establishment II/233/3, as the Canadian Army used it', paper: 127, sure: 'secondary', lacks: 'the platoons’ 2-inch mortars',
    line: 'Canadian battalions fought by the British establishment, under their own regiments’ names.',
    rear: 'the company’s storemen, drivers and batmen',
    parts: [P('Company HQ', 'hq', 16, [['br_hq', 1]])].concat(three('uk', 37, [['br_plhq', 1], ['br_canadian', 3], ['br_piat', 1, { name: 'PIAT' }]], 7)) });
  F('uk_pol_44', { nat: 'uk', kind: 'infantry', name: 'Polish Rifle Company', years: '1944–45', from: 19440201, to: 0, front: ['italy', 'west'], letter: '2',
    table: 'War Establishment II/233/3, as the Polish Armed Forces in the West used it', paper: 127, sure: 'secondary', lacks: 'the platoons’ 2-inch mortars',
    line: 'The army in exile, on British establishments and with British weapons: Cassino, the Falaise mace, Arnhem.',
    rear: 'the company’s storemen, drivers and batmen',
    parts: [P('Company HQ', 'hq', 16, [['br_hq', 1]])].concat(three('uk', 37, [['br_plhq', 1], ['br_polish', 3], ['br_piat', 1, { name: 'PIAT' }]])) });
  F('uk_para_44', { nat: 'uk', kind: 'airborne', name: 'Parachute Company', years: '1942–45', from: 19421108, to: 0, letter: 'A',
    table: 'War Establishment I/241/1, 28 February 1944', paper: 117, lacks: 'the sections’ 2-inch mortars',
    line: 'Three platoons of 34: a sergeant commands each section of ten, with a Sten, a Bren and a sniper’s rifle in every one.',
    rear: 'the storeman, clerk and batmen',
    parts: [P('Company HQ', 'hq', 15, [['br_hq', 1]])].concat(three('uk', 34, [['br_paraplhq', 1, { name: 'Platoon HQ' }], ['br_para', 3], ['br_piat', 1, { name: 'PIAT' }]])) });
  F('uk_airl_44', { nat: 'uk', kind: 'airborne', name: 'Airlanding Company', years: '1943–45', from: 19430709, to: 0, front: ['italy', 'west'], letter: 'D',
    table: 'War establishment of an airlanding battalion, 1943–44', paper: 124, sure: 'secondary',
    line: 'Glider infantry: four platoons instead of three, each sized to one Horsa. D Company of the Ox and Bucks took the canal bridge with these and two more.',
    rear: 'the company’s storemen',
    parts: [P('Company HQ', 'hq', 12, [['br_hq', 1]])].concat(each([22, 23, 24, 25], function (i) {
      return P('No. ' + i + ' Platoon', 'infantry', 27, [['br_paraplhq', 1, { name: 'Platoon HQ' }], ['br_airland', 3]]);
    }), [P('PIAT Teams', 'at', 4, [['br_piat', 2]])]) });
  F('uk_cdo_44', { nat: 'uk', kind: 'infantry', name: 'Commando Troop', years: '1943–45', from: 19430401, to: 0, front: ['italy', 'west'], letter: '3',
    table: 'Commando war establishment, 1943', paper: 65, sure: 'secondary',
    line: 'Half a company of picked men: two sections of thirty, each of three sub-sections, two of them with a Bren. Five fighting troops and a heavy weapons troop made a Commando of 450.',
    rear: 'nobody worth the name',
    parts: [P('Troop HQ', 'hq', 5, [['br_hq', 1, { name: 'Troop HQ' }]])].concat(each(['A', 'B'], function (s) { return P(s + ' Section', 'infantry', 30, [['br_commando', 2, { name: 'Bren Sub-section' }], ['br_cdo44', 1, { name: 'Assault Sub-section' }]]); }), [P('PIAT Team', 'at', 0, [['br_piat', 1]])]) });
  F('uk_cruiser_41', { nat: 'uk', kind: 'armour', name: 'Armoured Squadron', years: '1941–43', from: 19410615, to: 19430831, front: 'africa', letter: 'B',
    tanks: [['Crusader', 'br_crusader', 'ukcrusader'], ['Stuart', 'us_stuart', 'stuart'], ['Grant', 'br_grant', 'ukgrant'], ['Sherman', 'br_sherman', 'uksherman']],
    table: 'War establishment of an armoured regiment, 1941–42', paper: 130, sure: 'secondary',
    line: 'Sixteen cruisers: a headquarters troop and four troops of three. Many squadrons in the desert ran two or three types at once.',
    rear: 'the squadron’s echelon of fuel, ammunition and fitters',
    parts: [P('Squadron HQ', 'armour', 46, [['@', 1, { of: 4, name: 'HQ Troop' }]])].concat(troops(UK_TRP, 4, 15, [['@', 1, { of: 3, name: 'Troop' }]])) });
  F('uk_itank_41', { nat: 'uk', kind: 'armour', name: 'Infantry Tank Squadron', years: '1940–43', from: 19400510, to: 19430531, front: ['france40', 'africa'], letter: 'A', tanks: [['Matilda II', 'br_matilda', 'ukmatilda'], ['Valentine', 'br_valentine', 'ukvalentine']],
    table: 'War establishment of an army tank battalion, 1940–41', paper: 140, sure: 'secondary',
    line: 'Slow, thick tanks that went at the infantry’s pace: five troops of three and the squadron commander’s.',
    rear: 'the squadron’s echelon',
    parts: [P('Squadron HQ', 'armour', 50, [['@', 1, { of: 1, name: 'HQ tank' }]])].concat(troops(UK_TRP, 5, 12, [['@', 1, { of: 3, name: 'Troop' }]])) });
  F('uk_sherman_44', { nat: 'uk', kind: 'armour', name: 'Armoured Squadron (Sherman)', years: '1943–45', from: 19430901, to: 0, front: ['italy', 'west'], letter: 'A', tanks: [['Sherman', 'br_sherman', 'uksherman']],
    table: 'War establishment of an armoured regiment, 1943–44', paper: 155, sure: 'secondary',
    line: 'Nineteen tanks in Normandy: three at headquarters and four troops of four. The fourth tank of a troop was a Firefly, the only one that could be sure of a Tiger.',
    rear: 'the squadron’s echelon and fitters',
    parts: [P('Squadron HQ', 'armour', 60, [['@', 1, { of: 3, name: 'HQ tanks' }]])].concat(troops(UK_TRP, 4, 19, [['@', 1, { of: 3, plus: 'firefly', name: 'Troop' }]])) });
  F('uk_cromwell_44', { nat: 'uk', kind: 'armour', name: 'Armoured Squadron (Cromwell)', years: '1944–45', from: 19440606, to: 0, front: 'west', letter: 'B', tanks: [['Cromwell', 'br_cromwell', 'cromwell'], ['Comet', 'br_comet', 'ukcomet']],
    table: 'War establishment of an armoured regiment, 1943–44', paper: 155, sure: 'secondary',
    line: 'The Desert Rats’ fast squadrons: a headquarters of three and four troops, each of three Cromwells and a Firefly. The Comet squadrons of 1945 needed no Firefly.',
    rear: 'the squadron’s echelon and fitters',
    parts: [P('Squadron HQ', 'armour', 60, [['@', 1, { of: 3, name: 'HQ tanks' }]])].concat(troops(UK_TRP, 4, 19, [['@', 1, { of: 3, plus: 'firefly', name: 'Troop' }]])) });
  F('uk_churchill_44', { nat: 'uk', kind: 'armour', name: 'Tank Squadron (Churchill)', years: '1943–45', from: 19430201, to: 0, front: ['africa', 'italy', 'west'], letter: 'C', tanks: [['Churchill VII', 'br_churchill', 'churchill'], ['Churchill III', 'br_churchill3', 'ukchurchill3']],
    table: 'War establishment of a tank battalion, 1943–44', paper: 150, sure: 'secondary',
    line: 'Eighteen infantry tanks: three at headquarters and five troops of three, made to walk beside a rifle company and take what was fired at it.',
    rear: 'the squadron’s echelon and fitters',
    parts: [P('Squadron HQ', 'armour', 65, [['@', 1, { of: 3, name: 'HQ tanks' }]])].concat(troops(UK_TRP, 5, 15, [['@', 1, { of: 3, name: 'Troop' }]])) });
  F('uk_armdcar_44', { nat: 'uk', kind: 'recon', name: 'Armoured Car Squadron', years: '1942–45', from: 19420701, to: 0, front: ['africa', 'italy', 'west'], letter: 'C', tanks: [['Daimler', 'br_daimler', 'daimler'], ['Humber', 'br_humber', 'ukhumber'], ['Staghound', 'br_staghound', 'ukstaghound']],
    table: 'War establishment of an armoured car regiment, 1943–44', paper: 150, sure: 'secondary',
    line: 'The army’s eyes: troops of two armoured cars and two scout cars, which looked first and fought only if caught.',
    rear: 'the heavy troop, the assault troop and the echelon',
    parts: recon(troops(UK_TRP, 4, 12, [['@', 1, { of: 2, name: 'Armoured cars' }], ['br_dingo', 1, { of: 2, name: 'Scout cars' }]])) });

  // ---- Germany ----------------------------------------------------------------
  // The 1st Zug had a lieutenant; the 2nd and 3rd were a Feldwebel's by establishment.
  var ZUG = function (g, n, more) { return function (i) { return [[i === 0 ? 'ger_zugtrupp' : 'ger_zugtrupp_fw', 1, { name: 'Zugtrupp' }], [g, n || 3]].concat(more || []); }; };
  F('ger_rifle_40', { nat: 'ger', kind: 'infantry', name: 'Schützen-Kompanie', years: '1939–43', from: 19390901, to: 19430930, letter: '3.',
    table: 'KStN 131c, 1939 and 1 February 1941', paper: 191, sure: 'secondary', lacks: 'the platoons’ 5 cm mortars and the company’s three anti-tank rifles',
    line: 'Three platoons of four ten-man Gruppen, each round an MG34. The 1st, 2nd and 3rd companies were the I. Bataillon’s; the 4th had the heavy machine guns.',
    rear: 'the combat and baggage trains, 27 men with the horses',
    parts: [P('Kompanietrupp', 'hq', 44, [['ger_kptrupp', 1]])].concat(three('ger', 49, ZUG('ger_gruppe40', 4))) });
  F('ger_gren_44', { nat: 'ger', kind: 'infantry', name: 'Grenadier-Kompanie', years: '1943–45', from: 19431001, to: 0, letter: '2.',
    table: 'KStN 131n, 1 October 1943 and 1 May 1944', paper: 142,
    line: 'The company of the 1944 division, cut by a quarter: three platoons of three nine-man Gruppen round their MG42s, and two heavy machine guns of its own. Two officers in all: the 2nd and 3rd platoons had a Feldwebel.',
    rear: 'the drivers, the kitchen, clerks and craftsmen of the company train',
    parts: [P('Kompanietrupp', 'hq', 12, [['ger_kptrupp', 1]])].concat(three('ger', 33, ZUG('ger_gruppe44')),
      [P('s.M.G.-Gruppe', 'weapons', 18, [['ger_smg', 2]]), P('Panzerjagdtrupps', 'at', 0, [['ger_faust', 2, { name: 'Panzerfaust-Trupp' }]])]) });
  F('ger_vg_44', { nat: 'ger', kind: 'infantry', name: 'Volksgrenadier-Kompanie', years: '1944–45', from: 19440901, to: 0, front: ['west', 'east'], letter: '3.',
    table: 'KStN 131V, 1 September 1944', paper: 119,
    line: 'Fewer men and more automatic fire: two assault platoons with the Sturmgewehr, a third with rifles, six snipers. Two of its nine machine guns were spares.',
    rear: 'the company train',
    parts: [P('Kompanietrupp', 'hq', 14, [['ger_kptrupp', 1]]), P('Scharfschützen', 'recon', 6, [['ger_sniper2', 3, { name: 'Scharfschützen' }]])].concat(
      each([1, 2], function (i) { return P(i + '. Zug (Sturmzug)', 'infantry', 33, [['ger_vg_zug', 1, { name: 'Zugtrupp' }], ['ger_vg_sturm', 2, { name: 'Sturmgruppe' }], ['ger_vg_mg', 1, { name: 'MG-Gruppe' }]]); }),
      [P('3. Zug', 'infantry', 33, [['ger_vg_zug', 1, { name: 'Zugtrupp' }], ['ger_volks', 3]]), P('Panzerjagdtrupps', 'at', 0, [['ger_faust', 3, { name: 'Panzerfaust-Trupp' }]])]) });
  F('ger_pzgren_gp', { nat: 'ger', kind: 'infantry', name: 'Panzergrenadier-Kompanie (gp)', years: '1943–45', from: 19430401, to: 0, front: ['east', 'italy', 'west'], letter: '2.',
    table: 'KStN 1114 (gp), 1943–44; TM-E 30-451, figure 66', paper: 183,
    line: 'One battalion in the Panzer division rode in armoured half-tracks. Three platoons with two MG42s to a Gruppe, and a heavy platoon with four more on the Lafette and two mortars.',
    rear: 'the half-track crews and the company train',
    parts: [P('Kompanietrupp', 'hq', 16, [['ger_kptrupp', 1]])].concat(three('ger', 30, ZUG('ger_pzgren', 3, [['ger_251', 1, { of: 4, name: 'Schützenpanzer', ride: 1 }]])),
      [P('4. (schwerer) Zug', 'weapons', 50, [['ger_smg', 4], ['ger_mortar', 2, { name: '8 cm Trupp' }]])]) });
  F('ger_pzgren_mot', { nat: 'ger', kind: 'infantry', name: 'Panzergrenadier-Kompanie (mot)', years: '1942–45', from: 19420705, to: 0, letter: '6.',
    table: 'KStN 1114, 1943–44; TM-E 30-451, figure 72', paper: 197,
    line: 'The rest of the Panzer division’s infantry came up in lorries: twelve-man Gruppen with two machine guns each, and a heavy platoon.',
    rear: 'the drivers and the company train',
    parts: [P('Kompanietrupp', 'hq', 17, [['ger_kptrupp', 1]])].concat(three('ger', 43, ZUG('ger_pzgrenmot')),
      [P('4. (schwerer) Zug', 'weapons', 51, [['ger_smg', 4], ['ger_mortar', 2, { name: '8 cm Trupp' }]])]) });
  F('ger_ss_44', { nat: 'ger', kind: 'infantry', name: 'SS-Panzergrenadier-Kompanie', years: '1942–45', from: 19421101, to: 0, letter: '1.',
    table: 'KStN 1114, as the Waffen-SS used it; TM-E 30-451, figure 72', paper: 197, sure: 'secondary',
    line: 'The Army’s Panzergrenadier table, with first call on the weapons: ten men and two MG42s to a Gruppe, and a heavy platoon.',
    rear: 'the drivers and the company train',
    parts: [P('Kompanietrupp', 'hq', 17, [['ger_ss_zug', 1, { name: 'Kompanietrupp' }]])].concat(three('ger', 43, [['ger_ss_zug', 1, { name: 'Zugtrupp' }], ['ger_ss', 3]]),
      [P('4. (schwerer) Zug', 'weapons', 51, [['ger_smg', 4], ['ger_mortar', 2, { name: '8 cm Trupp' }]]), P('Panzerjagdtrupp', 'at', 0, [['ger_schreck', 1, { name: 'Panzerschreck' }]])]) });
  F('ger_fj_44', { nat: 'ger', kind: 'airborne', name: 'Fallschirmjäger-Kompanie', years: '1943–45', from: 19430701, to: 0, letter: '7.',
    table: 'Parachute rifle company, 1944; TM-E 30-451, figure 80', paper: 170,
    line: 'Parachute troops who seldom jumped after Crete and were the best infantry Germany had left: two machine guns to every ten-man Gruppe, twenty in the company.',
    rear: 'the company train',
    parts: [P('Kompanietrupp', 'hq', 36, [['ger_fj_zug', 1, { name: 'Kompanietrupp' }]])].concat(three('ger', 39, [['ger_fj_zug', 1, { name: 'Zugtrupp' }], ['ger_fj', 3]]),
      [P('Granatwerfergruppe', 'weapons', 17, [['ger_mortar', 3, { name: '8 cm Trupp' }]]), P('Panzerjagdtrupp', 'at', 0, [['ger_schreck', 1, { name: 'Panzerschreck' }]])]) });
  F('ger_fj_40', { nat: 'ger', kind: 'airborne', name: 'Fallschirmjäger-Kompanie', years: '1940–43', from: 19400409, to: 19430630, letter: '2.',
    table: 'Parachute rifle company, 1940–42', paper: 144, sure: 'secondary',
    line: 'The parachutists of Eben Emael and Crete: three platoons of Gruppen dropped with pistols and grenades, their rifles and machine guns in containers.',
    rear: 'the packing section',
    parts: [P('Kompanietrupp', 'hq', 20, [['ger_fj_zug', 1, { name: 'Kompanietrupp' }]])].concat(three('ger', 36, [['ger_fj_zug', 1, { name: 'Zugtrupp' }], ['ger_fj40', 3]])) });
  F('ger_geb_43', { nat: 'ger', kind: 'infantry', name: 'Gebirgsjäger-Kompanie', years: '1942–45', from: 19420526, to: 0, letter: '3.',
    table: 'Gebirgsjäger company on the KStN 131 pattern, 1941–44', paper: 180, sure: 'secondary',
    line: 'Mountain infantry: a rifle company with its own heavy machine guns and mortars, because in the hills nobody else’s would arrive in time.',
    rear: 'the mule train',
    parts: [P('Kompanietrupp', 'hq', 30, [['ger_kptrupp', 1]])].concat(three('ger', 36, ZUG('ger_gebirg')), [P('Schwerer Zug', 'weapons', 42, [['@smg', 2], ['ger_mortar', 2, { name: '8 cm Trupp' }]])]) });
  F('ger_pion_42', { nat: 'ger', kind: 'engineers', name: 'Pionier-Kompanie', years: '1939–45', from: 19390901, to: 0, letter: '1.',
    table: 'KStN 711 and 712 (Pionierkompanie), 1941', paper: 190, sure: 'secondary',
    line: 'The assault engineers sent for when a wall had to come down: Brest, the grain elevator, the Barrikady works. Satchel charges, flamethrowers, wire cutters, and heavy losses.',
    rear: 'the bridging and tool wagons',
    parts: [P('Kompanietrupp', 'hq', 40, [['ger_kptrupp', 1]])].concat(each([1, 2, 3], function (i) { return P(i + '. Zug', 'engineers', 50, [['ger_zugtrupp', 1], ['ger_pion42', 3]]); })) });
  F('ger_ost_44', { nat: 'ger', kind: 'infantry', name: 'Ost-Kompanie', years: '1943–44', from: 19430901, to: 19441231, front: ['west', 'italy'], letter: '4.',
    table: 'Ostbataillon company on the KStN 131 pattern, 1943', paper: 160, sure: 'secondary',
    line: 'Prisoners from the East in German uniform, with German sergeants, holding beaches they had no reason to die for.',
    rear: 'the company train',
    parts: [P('Kompanietrupp', 'hq', 25, [['ger_kptrupp', 1]])].concat(three('ger', 40, [['ger_zugtrupp_fw', 1, { name: 'Zugtrupp' }], ['ger_ost', 3], ['ger_mg', 1, { name: 'MG-Trupp' }]])) });
  F('ger_vsturm_45', { nat: 'ger', kind: 'infantry', name: 'Volkssturm-Kompanie', years: '1944–45', from: 19441018, to: 0, front: ['west', 'east'], letter: '2.',
    table: 'Volkssturm rifle company; TM-E 30-451, figures 166 and 167', paper: 102,
    line: 'Every man from sixteen to sixty: an armband, a rifle if there was one, a Panzerfaust, and a street to hold. The table gave each squad of nine a machine gun and three sub-machine guns; few saw them.',
    rear: 'nobody: they lived there',
    parts: [P('Kompanietrupp', 'hq', 6, [['ger_kptrupp', 1]])].concat(three('ger', 32, [['ger_zugtrupp_fw', 1, { name: 'Zugtrupp' }], ['ger_vsturm', 3]])) });
  F('ger_pz_40', { nat: 'ger', kind: 'armour', name: 'Leichte Panzer-Kompanie', years: '1939–40', from: 19390901, to: 19410131, letter: '1.', tanks: [['Pz III', 'ger_pz3f', 'gerpz3f'], ['Pz 38(t)', 'ger_pz38t', 'gerpz38t'], ['Pz 35(t)', 'ger_pz35t', 'gerpz35t'], ['Pz II', 'ger_pz2', 'gerpz2']],
    table: 'KStN 1171 (special equipment), 1939–40', paper: 150, sure: 'secondary',
    line: 'The company of the Sickle Cut, a patchwork: a light platoon of Panzer IIs and platoons of whatever the division had, Panzer IIIs or Czech 38(t)s.',
    rear: 'the repair section and the trains',
    parts: [P('Kompanietrupp', 'armour', 40, [['@', 1, { of: 2, name: 'Kompanietrupp' }]]), P('Leichter Zug', 'recon', 15, [['ger_pz2', 1, { of: 3, name: 'Leichter Zug' }]])].concat(troops(GER_ZUG, 3, 20, [['@', 1, { of: 4, name: 'Zug' }]])) });
  F('ger_pzm_40', { nat: 'ger', kind: 'armour', name: 'Mittlere Panzer-Kompanie', years: '1939–42', from: 19390901, to: 19420630, letter: '4.', tanks: [['Pz IV', 'ger_pz4e', 'gerpz4e']],
    table: 'KStN 1175, 1939 and 1 February 1941', paper: 170, sure: 'secondary',
    line: 'The support company: short-barrelled Panzer IVs that stood back and dealt with guns and houses while the light companies closed.',
    rear: 'the repair section and the trains',
    parts: [P('Kompanietrupp', 'armour', 40, [['@', 1, { of: 2, name: 'Kompanietrupp' }]]), P('Leichter Zug', 'recon', 15, [['ger_pz2', 1, { of: 5, name: 'Leichter Zug' }]])].concat(troops(GER_ZUG, 3, 20, HALB4)) });
  F('ger_pz_41', { nat: 'ger', kind: 'armour', name: 'Leichte Panzer-Kompanie', years: '1941–43', from: 19410201, to: 19430331, letter: '2.', tanks: [['Pz III (5 cm)', 'ger_pz3', 'panzer3'], ['Pz III F', 'ger_pz3f', 'gerpz3f'], ['Pz 38(t)', 'ger_pz38t', 'gerpz38t']],
    table: 'KStN 1171, 1 February 1941', paper: 170, sure: 'secondary',
    line: 'Seventeen Panzer IIIs in three platoons of five and a headquarters pair, with a light platoon of five Panzer IIs to scout for them.',
    rear: 'the repair section and the trains',
    parts: [P('Kompanietrupp', 'armour', 40, [['@', 1, { of: 2, name: 'Kompanietrupp' }]]), P('Leichter Zug', 'recon', 15, [['ger_pz2', 1, { of: 5, name: 'Leichter Zug' }]])].concat(troops(GER_ZUG, 3, 25, HALB5)) });
  F('ger_pz_43', { nat: 'ger', kind: 'armour', name: 'Panzer-Kompanie', years: '1942–44', from: 19420701, to: 19441031, letter: '5.', tanks: [['Pz IV (long)', 'ger_pz4', 'panzer4'], ['Panther', 'ger_panther', 'panther'], ['Pz III (5 cm)', 'ger_pz3', 'panzer3']],
    table: 'KStN 1175 and 1177, 1943–44 (17 tanks)', paper: 160,
    line: 'Seventeen tanks: three Züge of five and two for the company commander. A battalion’s companies were all Panzer IV or all Panther.',
    rear: 'the repair section and the trains',
    parts: [P('Kompanietrupp', 'armour', 85, [['@', 1, { of: 2, name: 'Kompanietrupp' }]])].concat(troops(GER_ZUG, 3, 25, HALB5)) });
  F('ger_pz_45', { nat: 'ger', kind: 'armour', name: 'Panzer-Kompanie', years: '1944–45', from: 19441101, to: 0, letter: '5.', tanks: [['Panther', 'ger_panther', 'panther'], ['Pz IV (long)', 'ger_pz4', 'panzer4']],
    table: 'KStN 1177 (fG), 1 November 1944; TM-E 30-451, figure 93', paper: 79,
    line: 'Fourteen tanks by the last table, three Züge of four and two at headquarters, and often half of that on the road.',
    rear: 'the relief crews; the workshops had gone to the battalion',
    parts: [P('Kompanietrupp', 'armour', 19, [['@', 1, { of: 2, name: 'Kompanietrupp' }]])].concat(troops(GER_ZUG, 3, 20, HALB4)) });
  F('ger_tiger_43', { nat: 'ger', kind: 'armour', name: 'schwere Panzer-Kompanie', years: '1942–45', from: 19420829, to: 0, letter: '1.', tanks: [['Tiger I', 'ger_tiger', 'tiger'], ['Tiger II', 'ger_kt', 'kingtiger']],
    table: 'KStN 1176e, 1 March 1943; KStN 1176 (fG), 1944', paper: 87,
    line: 'Fourteen Tigers: three Züge of four and two at headquarters. Army or corps troops, sent wherever the front was going.',
    rear: 'the relief crews',
    parts: [P('Kompanietrupp', 'armour', 27, [['@', 1, { of: 2, name: 'Kompanietrupp' }]])].concat(troops(GER_ZUG, 3, 20, HALB4)) });
  F('ger_stug_41', { nat: 'ger', kind: 'armour', name: 'Sturmgeschütz-Batterie', years: '1940–42', from: 19400510, to: 19421031, letter: '1.', tanks: [['StuG III B', 'ger_stugb', 'gerstugb'], ['StuG III (long)', 'ger_stug', 'stug']],
    table: 'KStN 446, 18 April 1941', paper: 126, sure: 'secondary',
    line: 'Artillerymen in turretless Panzers, there to shoot the infantry on to its objective: three Züge of two guns and the battery commander’s.',
    rear: 'the ammunition column and repair section',
    parts: [P('Batterietrupp', 'armour', 60, [['@', 1, { of: 1, name: 'Batteriechef' }]])].concat(troops(GER_ZUG, 3, 22, [['@', 1, { of: 2, name: 'Zug' }]])) });
  F('ger_stug_43', { nat: 'ger', kind: 'armour', name: 'Sturmgeschütz-Batterie', years: '1942–45', from: 19421101, to: 0, letter: '2.', tanks: [['StuG III G', 'ger_stug', 'stug'], ['StuG IV', 'ger_stug4', 'gerstug4']],
    table: 'KStN 446A, 1 November 1942 (10 guns); 446B, 1 February 1944 (14 guns)', paper: 130, sure: 'secondary',
    line: 'The infantry’s own armour by 1943 and its best tank killer: three Züge of three long guns, and from 1944 a fourth of howitzers.',
    rear: 'the ammunition column and repair section',
    parts: [P('Batterietrupp', 'armour', 50, [['@', 1, { of: 1, name: 'Batteriechef' }], ['@', 1, { of: 1, name: 'Reservegeschütz', from: 19440201 }]])].concat(troops(GER_ZUG, 3, 20, [['@', 1, { of: 3, name: 'Zug' }]]),
      [P('4. Zug (Haubitzen)', 'armour', 20, [['ger_stuh42', 1, { of: 3, name: 'StuH-Zug', from: 19440201 }]])]) });
  F('ger_pzjg_44', { nat: 'ger', kind: 'armour', name: 'Panzerjäger-Kompanie (Sf)', years: '1942–45', from: 19420501, to: 0, letter: '1.', tanks: [['Marder III', 'ger_marder', 'marder'], ['Hetzer', 'ger_hetzer', 'hetzer'], ['Jagdpanzer IV', 'ger_jagdpz4', 'jagdpz4'], ['Nashorn', 'ger_nashorn', 'nashorn'], ['Jagdpanther', 'ger_jagd', 'jagdpanther']],
    table: 'KStN 1148 and 1149, 1943–44', paper: 120, sure: 'secondary',
    line: 'The division’s tank hunters on tracks: three Züge of four and two at headquarters, laid in ambush along the enemy armour’s road.',
    rear: 'the ammunition column',
    parts: [P('Kompanietrupp', 'armour', 40, [['@', 1, { of: 2, name: 'Kompanietrupp' }]])].concat(troops(GER_ZUG, 3, 20, HALB4)) });
  F('ger_aufkl_44', { nat: 'ger', kind: 'recon', name: 'Panzerspäh-Kompanie', years: '1939–45', from: 19390901, to: 0, letter: '1.', tanks: [['Sd.Kfz. 222', 'ger_222', 'sdkfz222'], ['Puma', 'ger_puma', 'puma']],
    table: 'KStN 1162, 1941 and 1943', paper: 110, sure: 'secondary',
    line: 'Armoured cars that went ahead of the division in patrols of two or three to find the enemy, and came back to say so.',
    rear: 'the repair section and the signallers',
    parts: recon(troops(function (i) { return i + '. Spähtrupp'; }, 3, 20, [['@', 1, { of: 2, name: 'Panzerspähwagen' }]])).concat([P('Aufklärer', 'recon', 20, [['ger_aufklarer', 2, { name: 'Schützentrupp' }]])]) });

  // ---- Soviet Union -------------------------------------------------------------
  F('sov_rifle_41', { nat: 'sov', kind: 'infantry', name: 'Strelkovaya Rota', years: '1939–42', from: 19390501, to: 19421209, letter: '2-ya',
    table: 'shtat 04/401, 5 April 1941', tableFrom: 19410405, paper: 178, lacks: 'the platoons’ 50 mm mortars',
    line: 'The big rifle company of the first summer: three platoons of four eleven-man squads, a DP in each, and its own pair of Maxims. The tables of 1941–42 kept cutting it.',
    rear: 'the starshina’s wagon and the clerk',
    parts: [P('Komroty', 'hq', 11, [['sov_rota42', 1, { name: 'Komroty' }]]), P('Snaypery', 'recon', 2, [['sov_sniper', 1, { name: 'Snayperskaya Para' }]])].concat(three('sov', 51, [['sov_plhq41', 1, { name: 'Komvzvod' }], ['sov_otd41', 4]]),
      [P('Pulemyotny Vzvod', 'weapons', 12, [['sov_maxim', 2, { name: 'Maxim' }]])]) });
  F('sov_rifle_43', { nat: 'sov', kind: 'infantry', name: 'Strelkovaya Rota', years: '1942–45', from: 19421210, to: 0, letter: '5-ya',
    table: 'shtat 04/551, 10 December 1942', paper: 141, lacks: 'the company’s two 50 mm mortars',
    line: 'The company that went from Stalingrad to the Vistula: platoons of forty with two snipers each, four nine-man squads, two of them with two DPs, and one Maxim. In the field it was lucky to have half.',
    rear: 'the clerk and the mortar section',
    parts: [P('Komroty', 'hq', 8, [['sov_rota42', 1, { name: 'Komroty' }]])].concat(three('sov', 40, [['sov_plhq', 1, { name: 'Komvzvod' }], ['sov_rifle', 2], ['sov_otdh', 2]]),
      [P('Pulemyotny Raschyot', 'weapons', 6, [['sov_maxim', 1, { name: 'Maxim' }]])]) });
  F('sov_guards_43', { nat: 'sov', kind: 'infantry', name: 'Gvardeyskaya Strelkovaya Rota', years: '1942–45', from: 19421210, to: 0, letter: '3-ya',
    table: 'shtat 04/501, 10 December 1942', paper: 143, sure: 'secondary', lacks: 'the company’s 50 mm mortars',
    line: 'Divisions that had earned the title got more of everything automatic: two DPs in every squad and more sub-machine guns.',
    rear: 'the clerk and the mortar section',
    parts: [P('Komroty', 'hq', 8, [['sov_rota42', 1, { name: 'Komroty' }]])].concat(three('sov', 40, [['sov_plhq', 1, { name: 'Komvzvod' }], ['sov_guards', 4]]),
      [P('Pulemyotny Raschyot', 'weapons', 6, [['sov_maxim', 1, { name: 'Maxim' }]])]) });
  F('sov_rifle_44', { nat: 'sov', kind: 'infantry', name: 'Strelkovaya Rota (avtomatchiki)', years: '1944–45', from: 19440201, to: 0, letter: '1-ya',
    table: 'shtat 04/550 series, as changed in early 1944', paper: 141, sure: 'secondary', lacks: 'the company’s 50 mm mortars',
    line: 'One rifle platoon in three was re-armed throughout with sub-machine guns and led the assault. Many divisions made the change; many could not man it.',
    rear: 'the clerk and the mortar section',
    parts: [P('Komroty', 'hq', 8, [['sov_rota42', 1, { name: 'Komroty' }]]),
      P('1-y Vzvod (avtomatchiki)', 'infantry', 40, [['sov_plhq41', 1, { name: 'Komvzvod' }], ['sov_smg', 4]])].concat(
      each([2, 3], function (i) { return P(i + '-y Vzvod', 'infantry', 40, [['sov_plhq', 1, { name: 'Komvzvod' }], ['sov_rifle', 2], ['sov_otdh', 2]]); }),
      [P('Pulemyotny Raschyot', 'weapons', 6, [['sov_maxim', 1, { name: 'Maxim' }]])]) });
  F('sov_smg_43', { nat: 'sov', kind: 'infantry', name: 'Rota Avtomatchikov', years: '1941–45', from: 19411012, to: 0, letter: '',
    table: 'Regimental sub-machine gun company, 1941–43', paper: 100, sure: 'secondary',
    line: 'Every rifle regiment had one: three platoons with nothing but PPShs, the colonel’s reserve for a breach or a hole in the line. The tank brigades carried theirs on the tanks.',
    rear: 'the clerk',
    parts: [P('Komroty', 'hq', 7, [['sov_rota42', 1, { name: 'Komroty' }]])].concat(three('sov', 31, [['sov_plhq41', 1, { name: 'Komvzvod' }], ['sov_smg', 3]])) });
  F('sov_storm_42', { nat: 'sov', kind: 'infantry', name: 'Shturmovye Gruppy', years: 'Stalingrad, 1942–43', from: 19420901, to: 19430202, front: 'east', letter: '',
    table: 'Chuikov’s instructions to the 62nd Army, autumn 1942', paper: 90, sure: 'secondary',
    line: 'The answer to the city: no companies in line but small groups made up for one house. An assault group of six or eight goes in, a reinforcement group follows with the machine guns and anti-tank rifles and blocks the ways in, a reserve feeds both.',
    rear: 'nobody: the rear was the river bank',
    parts: [P('Komroty', 'hq', 6, [['sov_rota42', 1, { name: 'Komroty' }]])].concat(each([1, 2, 3], function (i) {
      return P('Shturmovaya Gruppa ' + i, 'infantry', 28, [['sov_storm', 1, { name: 'Shturmovoye Otd.' }], ['sov_smg', 1, { name: 'Rezerv' }], ['sov_maxim', 1, { name: 'Maxim' }], ['sov_ptrd', 1, { name: 'PTRD' }], ['sov_sniper', 1, { name: 'Snaypery' }]]);
    })) });
  F('sov_storm_45', { nat: 'sov', kind: 'infantry', name: 'Shturmovoy Otryad', years: '1944–45', from: 19440901, to: 0, front: 'east', letter: '',
    table: 'Red Army instructions for city fighting, 1944–45', paper: 125, sure: 'secondary',
    line: 'Berlin’s building block: a rifle company with sub-machine guns, sappers, guns over open sights and tanks or assault guns to every group, one street and one row of houses to each.',
    rear: 'the clerk and the wagons',
    parts: [P('Komroty', 'hq', 8, [['sov_rota42', 1, { name: 'Komroty' }]])].concat(each([1, 2, 3], function (i) {
      return P('Shturmovaya Gruppa ' + i, 'infantry', 39, [['sov_storm', 2, { name: 'Shturmovoye Otd.' }], ['sov_guards', 1, { name: 'Ognevoye Otd.' }], ['sov_sapper', 1, { name: 'Sapyory' }], ['sov_maxim', 1, { name: 'Maxim' }]]);
    })) });
  F('sov_penal_42', { nat: 'sov', kind: 'infantry', name: 'Shtrafnaya Rota', years: '1942–45', from: 19420728, to: 0, front: 'east', letter: '',
    table: 'Independent penal company, Order No. 227, 28 July 1942', paper: 150, sure: 'secondary',
    line: 'Men sent to pay for a crime or a retreat “with blood”: officers and sergeants from the line, rifles, and the worst ground.',
    rear: 'the permanent staff',
    parts: [P('Komroty', 'hq', 15, [['sov_rota42', 1, { name: 'Komroty' }]])].concat(three('sov', 45, [['sov_plhq41', 1, { name: 'Komvzvod' }], ['sov_penal', 4]])) });
  F('sov_tank_41', { nat: 'sov', kind: 'armour', name: 'Lyogkaya Tankovaya Rota', years: '1939–42', from: 19390501, to: 19421231, letter: '1-ya', tanks: [['BT-7', 'sov_bt7', 'sovbt7'], ['T-26', 'sov_t26', 'sovt26'], ['BT-5', 'sov_bt5', 'sovbt5']],
    table: 'Tank battalion shtat, 1940–41', paper: 60, sure: 'secondary',
    line: 'Seventeen light tanks, three platoons of five and two at headquarters: fast, thinly armoured, few with a radio beyond the company commander’s.',
    rear: 'the relief drivers',
    parts: [P('Komroty', 'armour', 6, [['@', 1, { of: 2, name: 'Komroty' }]])].concat(troops(function (i) { return i + '-y Vzvod'; }, 3, 15, [['@', 1, { of: 2, name: 'Para' }], ['@', 1, { of: 3, name: 'Vzvod' }]])) });
  F('sov_t34_43', { nat: 'sov', kind: 'armour', name: 'Tankovaya Rota (T-34)', years: '1941–45', from: 19410622, to: 0, front: 'east', letter: '2-ya', tanks: [['T-34/76', 'sov_t3476', 't3476'], ['T-34-85', 'sov_t34', 't3485']],
    table: 'Tank brigade shtat 010/500, November 1943 (battalion 010/501)', paper: 46, sure: 'secondary',
    line: 'Ten tanks: three platoons of three and the company commander’s. Two companies and one tank made a battalion of twenty-one, three battalions a brigade of sixty-five.',
    rear: 'nobody',
    parts: [P('Komroty', 'armour', 7, [['@', 1, { of: 1, name: 'Komandir' }]])].concat(troops(function (i) { return i + '-y Vzvod'; }, 3, 13, [['@', 1, { of: 3, name: 'Vzvod' }]])) });
  F('sov_t70_42', { nat: 'sov', kind: 'armour', name: 'Lyogkaya Tankovaya Rota', years: '1942–43', from: 19420626, to: 19431231, front: 'east', letter: '3-ya', tanks: [['T-70', 'sov_t70', 'sovt70'], ['T-60', 'sov_t60', 'sovt60']],
    table: 'Tank brigade shtat 010/270, July 1942', paper: 30, sure: 'secondary',
    line: 'The mixed brigades of 1942 had these two-man tanks beside the T-34s, for want of enough T-34s.',
    rear: 'nobody',
    parts: [P('Komroty', 'armour', 3, [['@', 1, { of: 1, name: 'Komandir' }]])].concat(troops(function (i) { return i + '-y Vzvod'; }, 3, 6, [['@', 1, { of: 3, name: 'Vzvod' }]])) });
  F('sov_kv_42', { nat: 'sov', kind: 'armour', name: 'Tyazhyolaya Tankovaya Rota', years: '1941–45', from: 19410622, to: 0, front: 'east', letter: '1-ya', tanks: [['KV-1', 'sov_kv1', 'kv1'], ['KV-1S', 'sov_kv1s', 'sovkv1s'], ['KV-85', 'sov_kv85', 'sovkv85'], ['IS-2', 'sov_is2', 'is2']],
    table: 'Guards heavy tank regiment, October 1942; shtat 010/460, February 1944', paper: 30, sure: 'secondary',
    line: 'Five heavy tanks: two platoons of two and the commander’s. Four such companies made a breakthrough regiment of twenty-one, given to an army for one operation.',
    rear: 'nobody',
    parts: [P('Komroty', 'armour', 6, [['@', 1, { of: 1, name: 'Komandir' }]])].concat(troops(function (i) { return i + '-y Vzvod'; }, 2, 12, [['@', 1, { of: 2, name: 'Vzvod' }]])) });
  F('sov_su_43', { nat: 'sov', kind: 'armour', name: 'Samokhodnaya Batareya', years: '1943–45', from: 19430201, to: 0, front: 'east', letter: '2-ya', tanks: [['SU-76M', 'sov_su76', 'su76'], ['SU-85', 'sov_su85', 'sovsu85'], ['SU-100', 'sov_su100', 'su100'], ['SU-152', 'sov_su152', 'sovsu152'], ['ISU-152', 'sov_isu152', 'isu152'], ['ISU-122', 'sov_isu122', 'sovisu122']],
    table: 'Self-propelled artillery regiment of 21 guns, 1944', paper: 25, sure: 'secondary',
    line: 'Five guns: two platoons of two and the battery commander’s, four batteries and one gun to a regiment of twenty-one. The SU-76s walked with the infantry; the big ones broke bunkers.',
    rear: 'nobody',
    parts: [P('Komandir Batarei', 'armour', 5, [['@', 1, { of: 1, name: 'Komandir' }]])].concat(troops(function (i) { return i + '-y Vzvod'; }, 2, 10, [['@', 1, { of: 2, name: 'Vzvod' }]])) });

  // ---- France ---------------------------------------------------------------------
  F('fr_volt_40', { nat: 'fr', kind: 'infantry', name: 'Compagnie de voltigeurs', years: '1939–40', from: 19390901, to: 19400625, front: 'france40', letter: '3e',
    table: 'Compagnie de fusiliers-voltigeurs, infantry regiment type N-E, 1939', paper: 190, sure: 'secondary',
    line: 'Four sections of three twelve-man groupes de combat, each a crew for one FM 24/29, and the company’s 60 mm mortar. A French section is a platoon.',
    rear: 'the supply section and the kitchen',
    parts: [P('Commandement', 'hq', 33, [['fr_cmdt40', 1, { name: 'Commandement' }]]), P('Mortier de 60', 'weapons', 5, [['fr_mort60', 1]])].concat(each([1, 2, 3, 4], function (i) {
      return P(partName('fr', 'infantry', i), 'infantry', 38, [['fr_chef40', 1], ['fr_groupe40', 3]]);
    })) });
  F('fr_legion_42', { nat: 'fr', kind: 'infantry', name: 'Compagnie de la Légion', years: '1940–43', from: 19400626, to: 19430831, front: 'africa', letter: '6e',
    table: '13e demi-brigade de Légion étrangère, Western Desert, 1942', paper: 140, sure: 'secondary',
    line: 'The Foreign Legion at Bir Hakeim: French machine guns, British rations and transport, and more automatic weapons and anti-tank guns than any table allowed.',
    rear: 'the drivers and the kitchen',
    parts: [P('Commandement', 'hq', 15, [['fr_cmdt40', 1, { name: 'Commandement' }]]), P('Mortier de 60', 'weapons', 5, [['fr_mort60', 1]])].concat(each([1, 2, 3], function (i) {
      return P(partName('fr', 'infantry', i), 'infantry', 40, [['fr_chef40', 1], ['fr_legion', 3]]);
    })) });
  F('fr_tir_44', { nat: 'fr', kind: 'infantry', name: 'Compagnie de tirailleurs', years: '1943–45', from: 19431101, to: 0, front: ['italy', 'west'], letter: '2e',
    table: 'US T/O&E 7-17, as the French Army rearmed on it, 1943–44', paper: 193, sure: 'secondary',
    line: 'The Army of Africa, rearmed by the Americans and organised by their table: it turned the Gustav Line where nobody else had thought of going.',
    rear: 'the drivers, cooks and clerks',
    parts: [P('Commandement', 'hq', 35, [['fr_cmdt40', 1, { name: 'Commandement' }]])].concat(each([1, 2, 3], function (i) { return P(partName('fr', 'infantry', i), 'infantry', 41, [['fr_chef40', 1], ['fr_groupe44', 3]]); }),
      [P('Section d’accompagnement', 'weapons', 35, [['fr_hotch', 2, { name: 'Mitrailleuse' }], ['fr_mort60', 3], ['fr_bazooka2', 2]])]) });
  F('fr_maquis_44', { nat: 'fr', kind: 'infantry', name: 'Compagnie FFI', years: '1944', from: 19440101, to: 19440930, front: 'west', letter: '1re',
    table: 'Forces françaises de l’intérieur, summer 1944: no table', paper: 120, sure: 'secondary',
    line: 'Maquisards with Stens from the parachute containers, thirty to a section by the resistance’s own rule of thumb. They knew every path and could not face a tank.',
    rear: 'nobody',
    parts: [P('Commandement', 'hq', 6, [['fr_cmdt40', 1, { name: 'Commandement' }]])].concat(each([1, 2, 3], function (i) { return P(partName('fr', 'infantry', i), 'infantry', 30, [['fr_maquis', 4]]); })) });
  F('fr_somua_40', { nat: 'fr', kind: 'armour', name: 'Escadron de Somua', years: '1939–40', from: 19390901, to: 19400625, front: 'france40', letter: '1er', tanks: [['Somua S35', 'fr_somua', 'frsomua'], ['Hotchkiss H39', 'fr_h39', 'frh39'], ['Hotchkiss H35', 'fr_h35', 'frh35']],
    table: 'Division légère mécanique, 1939–40', paper: 130, sure: 'secondary',
    line: 'Twenty-one tanks: the squadron commander’s and four pelotons of five. The cavalry’s light mechanised divisions met the Panzers with these at Hannut.',
    rear: 'the squadron’s echelon',
    parts: [P('Commandant d’escadron', 'armour', 20, [['@', 1, { of: 1, name: 'Commandant' }]])].concat(troops(function (i) { return i + (i === 1 ? 'er' : 'e') + ' Peloton'; }, 4, 15, [['@', 1, { of: 2, name: 'Patrouille' }], ['@', 1, { of: 3, name: 'Peloton' }]])) });
  F('fr_b1_40', { nat: 'fr', kind: 'armour', name: 'Compagnie de chars B', years: '1939–40', from: 19390901, to: 19400625, front: 'france40', letter: '3e', tanks: [['Char B1 bis', 'fr_b1bis', 'frb1bis'], ['Char D2', 'fr_d2', 'frd2']],
    table: 'Bataillon de chars de combat (B1 bis), 1939–40', paper: 95, sure: 'secondary',
    line: 'Ten heavy tanks named for French provinces and victories: three sections of three and the captain’s. At Stonne one of them drove through a German column and came out the other side.',
    rear: 'the échelon',
    parts: [P('Commandant de compagnie', 'armour', 20, [['@', 1, { of: 1, name: 'Capitaine' }]])].concat(troops(function (i) { return partName('fr', 'infantry', i); }, 3, 15, [['@', 1, { of: 3, name: 'Section' }]])) });
  F('fr_r35_40', { nat: 'fr', kind: 'armour', name: 'Compagnie de chars légers', years: '1939–40', from: 19390901, to: 19400625, front: 'france40', letter: '2e', tanks: [['Renault R35', 'fr_r35', 'frr35'], ['Hotchkiss H39', 'fr_h39', 'frh39'], ['FCM 36', 'fr_fcm36', 'frfcm36']],
    table: 'Bataillon de chars de combat (R35), 1939–40', paper: 75, sure: 'secondary',
    line: 'Thirteen two-man tanks, four sections of three and the captain’s, parcelled out to the infantry a company at a time.',
    rear: 'the échelon',
    parts: [P('Commandant de compagnie', 'armour', 15, [['@', 1, { of: 1, name: 'Capitaine' }]])].concat(troops(function (i) { return partName('fr', 'infantry', i); }, 4, 6, [['@', 1, { of: 3, name: 'Section' }]])) });
  F('fr_2db_44', { nat: 'fr', kind: 'armour', name: 'Compagnie de chars (2e DB)', years: '1944–45', from: 19440801, to: 0, front: 'west', letter: '2e', tanks: [['M4A2', 'fr_m4a2', 'frm4a2']],
    table: 'US T/O&E 17-27, as the 2e Division blindée used it', paper: 122, sure: 'secondary',
    line: 'Leclerc’s Shermans, named for French victories, organised as an American medium company: seventeen tanks, sections of five.',
    rear: 'the échelon',
    parts: [P('Commandement', 'armour', 47, [['@', 1, { of: 2, name: 'Commandement' }]])].concat(troops(function (i) { return partName('fr', 'infantry', i); }, 3, 25, [['@', 1, { of: 2, name: 'Patrouille' }], ['@', 1, { of: 3, name: 'Section' }]])) });

  // ---- Italy --------------------------------------------------------------------------
  F('it_fuc_40', { nat: 'it', kind: 'infantry', name: 'Compagnia fucilieri', years: '1940–43', from: 19400610, to: 19430908, letter: '7ª',
    table: 'Compagnia fucilieri, 1940; TM 30-420', paper: 140, sure: 'secondary', lacks: 'the Brixia 45 mm mortars',
    line: 'Three platoons of two twenty-man squadre, each split into a rifle group of eleven and a machine gun group of nine with both Breda 30s: no other army kept its light machine guns so far from its rifles.',
    rear: 'the company’s mules and kitchen',
    parts: [P('Comando di Compagnia', 'hq', 14, [['it_hq', 1]])].concat(three('it', 42, [['it_plhq', 1], ['it_fuc40', 2, { name: 'Gruppo fucilieri' }], ['it_mitr40', 2, { name: 'Gruppo mitragl.' }]])) });
  F('it_bers_41', { nat: 'it', kind: 'infantry', name: 'Compagnia bersaglieri', years: '1940–43', from: 19400610, to: 19430908, letter: '3ª',
    table: 'Compagnia bersaglieri, 1941', paper: 140, sure: 'secondary', lacks: 'the Brixia 45 mm mortars',
    line: 'The plumed light infantry of the armoured divisions, on motorcycles or lorries, and the Italian units the British were most wary of.',
    rear: 'the drivers and the kitchen',
    parts: [P('Comando di Compagnia', 'hq', 14, [['it_hq', 1]])].concat(three('it', 42, [['it_plhq', 1], ['it_bers_fuc', 2, { name: 'Gruppo fucilieri' }], ['it_bers_mitr', 2, { name: 'Gruppo mitragl.' }]])) });
  F('it_m13_41', { nat: 'it', kind: 'armour', name: 'Compagnia carri M', years: '1940–43', from: 19401209, to: 19430513, front: 'africa', letter: '1ª', tanks: [['M13/40', 'it_m1340', 'itm1340']],
    table: 'Battaglione carri M, 1941', paper: 75, sure: 'secondary',
    line: 'Sixteen medium tanks, three platoons of five and the captain’s, with a good 47 mm gun and nothing else to spare.',
    rear: 'the fitters',
    parts: [P('Comando', 'armour', 12, [['@', 1, { of: 1, name: 'Comandante' }]])].concat(troops(function (i) { return partName('it', 'infantry', i); }, 3, 21, [['@', 1, { of: 2, name: 'Pattuglia' }], ['@', 1, { of: 3, name: 'Plotone' }]])) });
  F('it_semo_42', { nat: 'it', kind: 'armour', name: 'Batteria semoventi 75/18', years: '1942–43', from: 19420526, to: 19430908, front: ['africa', 'italy'], letter: '1ª', tanks: [['Semovente 75/18', 'it_semovente', 'itsemovente']],
    table: 'Gruppo semoventi da 75/18, 1942', paper: 60, sure: 'secondary',
    line: 'Four assault guns, the one Italian armoured vehicle that could stop a Grant.',
    rear: 'the ammunition trucks',
    parts: troops(function (i) { return i + 'ª Sezione'; }, 2, 15, [['@', 1, { of: 2, name: 'Sezione' }]]) });

  // ---- Japan --------------------------------------------------------------------------
  F('jp_b_41', { nat: 'jp', kind: 'infantry', name: 'Hohei Chūtai', years: '1939–45', from: 19390511, to: 0, letter: 'Dai-3',
    table: 'Type B division rifle company; TM-E 30-480, chapter III', paper: 181,
    line: 'Three platoons of 54, each of three thirteen-man sections with a light machine gun and a fourth with three grenade dischargers: the platoon was the attack.',
    rear: 'the company’s clerks, tailors and cooks',
    parts: [P('Chūtai Honbu', 'hq', 19, [['jp_hq', 1]])].concat(three('jp', 54, [['jp_plhq', 1], ['jp_rifle', 3], ['jp_gd', 1, { name: 'Tekidantō Buntai' }]])) });
  F('jp_snlf_42', { nat: 'jp', kind: 'infantry', name: 'Rikusentai Chūtai', years: '1941–45', from: 19411208, to: 0, front: 'pacific', letter: 'Dai-2',
    table: 'Special Naval Landing Force rifle company, 1942–43', paper: 200, sure: 'secondary',
    line: 'The Navy’s own infantry, who held Betio: rifle platoons with a light machine gun to a section, and heavy machine guns with the company.',
    rear: 'the base party',
    parts: [P('Chūtai Honbu', 'hq', 22, [['jp_hq', 1]])].concat(three('jp', 46, [['jp_plhq', 1], ['jp_snlf', 3], ['jp_gd', 1, { name: 'Tekidantō Buntai' }]]), [P('Kikanjū Shōtai', 'weapons', 40, [['jp_type92', 4]])]) });
  F('jp_tank_42', { nat: 'jp', kind: 'armour', name: 'Sensha Chūtai', years: '1939–45', from: 19390701, to: 0, letter: 'Dai-1', tanks: [['Chi-Ha', 'jp_chiha', 'jpchiha'], ['Shinhōtō Chi-Ha', 'jp_shinhoto', 'jpshinhoto']],
    table: 'Medium tank company of a tank regiment; TM-E 30-480, chapter III', paper: 80, sure: 'secondary', lacks: 'its two light tanks',
    line: 'Ten medium tanks, three platoons of three and the captain’s.',
    rear: 'the ammunition and repair platoon',
    parts: [P('Chūtaichō', 'armour', 5, [['@', 1, { of: 1, name: 'Chūtaichō' }]])].concat(troops(function (i) { return partName('jp', 'infantry', i); }, 3, 13, [['@', 1, { of: 3, name: 'Shōtai' }]])) });

  // ===========================================================================
  // ATTACHMENTS — what the battalion and the division could lend, and how much
  // ===========================================================================
  // `max` counts the element as it is offered (a section of two guns), out of
  // what one battalion, regiment or division held. The fourth list is what is
  // suggested to [an attacker, a defender, a meeting engagement, a recon].
  // `g` is what the lent troops are called on the field, [one, more].
  var ATTACH = {}, ORDER_A = [];
  var ACATS = [['weapons', 'Machine guns and mortars'], ['at', 'Anti-tank'], ['engineers', 'Engineers'], ['armour', 'Armour'], ['infantry', 'Infantry'], ['recon', 'Reconnaissance'], ['guns', 'Guns'], ['other', 'Attached']];
  function A(id, nat, cat, name, lvl, max, els, s, o) {
    o = o || {}; o.id = id; o.nat = nat; o.cat = cat; o.name = name; o.lvl = lvl; o.max = max; o.els = els; o.s = s || [0, 0, 0, 0];
    ATTACH[id] = o; ORDER_A.push(id);
  }
  var INF = [1, 1, 1, 1];
  A('us_hmg', 'us', 'weapons', 'Heavy MG section (2)', 'battalion', 4, [['us_hmg', 2]], [0, 2, 1, 0], { g: ['Heavy MG Section', 'Heavy MG Platoon'], note: 'Two water-cooled Brownings. Company D had eight, in two platoons (T/O&E 7-18).' });
  A('us_81', 'us', 'weapons', '81 mm mortar section (2)', 'battalion', 3, [['us_mortar', 2, { name: '81 mm Squad' }]], [1, 1, 1, 0], { g: ['81 mm Section', '81 mm Mortar Platoon'], note: 'Two tubes of the battalion’s six (T/O&E 7-18).' });
  A('us_42in', 'us', 'weapons', '4.2-inch mortar platoon (4)', 'corps', 1, [['us_mortar42', 4, { name: '4.2-inch' }]], null, { from: 19430709, g: ['4.2-inch Platoon'], note: 'Four rifled mortars of a chemical mortar battalion.' });
  A('us_57', 'us', 'at', '57 mm gun', 'battalion', 3, [['us_57mm', 1, { name: '57 mm Squad' }]], [0, 2, 1, 0], { g: ['57 mm Squad', 'Anti-Tank Platoon'], note: 'The battalion’s anti-tank platoon had three; the regiment’s company nine more.' });
  A('us_37', 'us', 'at', '37 mm gun', 'battalion', 4, [['us_37mm', 1, { name: '37 mm Squad' }]], [0, 2, 1, 0], { to: 19430708, g: ['37 mm Squad', 'Anti-Tank Platoon'], note: 'The battalion’s four, until the 57 mm replaced them in 1943.' });
  A('us_3in', 'us', 'at', '3-inch gun section (2)', 'corps', 2, [['us_3inch', 2, { name: '3-inch Squad' }]], null, { g: ['3-inch Section', '3-inch Platoon'], note: 'A towed tank destroyer platoon had four (T/O&E 18-37).' });
  A('us_baz', 'us', 'at', 'Bazooka team', 'company', 2, [['us_bazooka', 1]], [0, 1, 0, 0], { g: ['Bazooka Team', 'Bazooka Teams'] });
  A('us_eng', 'us', 'engineers', 'Engineer squad', 'division', 3, [['us_engineer', 1, { name: 'Engineer Squad' }]], [1, 0, 0, 0], { g: ['Engineer Squad', 'Engineer Platoon'], note: 'One engineer platoon of three squads usually worked with a battalion (T/O&E 5-17).' });
  A('us_flame', 'us', 'engineers', 'Flamethrower team', 'division', 2, [['us_flame', 1, { name: 'Flamethrower Team' }]], null, { g: ['Flamethrower Team', 'Flamethrower Teams'] });
  A('us_tanks', 'us', 'armour', 'Tank platoon (5)', 'division', 3, [['@us', 1, { of: 2, name: 'Light Section' }], ['@us', 1, { of: 3, name: 'Heavy Section' }]], [1, 0, 1, 0], { g: ['Tank Platoon'], note: 'From the tank battalion attached to nearly every infantry division: a company of three platoons to a regiment.' });
  A('us_tds', 'us', 'armour', 'Tank destroyer platoon (4)', 'corps', 1, [['@ustd', 2, { of: 2, name: 'Gun Section' }]], [0, 1, 0, 0], { front: ['africa', 'italy', 'west'], g: ['TD Platoon'], note: 'Four guns of a self-propelled tank destroyer battalion (T/O&E 18-27).' });
  A('us_persh', 'us', 'armour', 'M26 Pershing', 'corps', 5, [['us_pershing', 1, { of: 1, name: 'M26 Pershing' }]], null, { g: ['Pershing'], note: 'Twenty came to the 3rd and 9th Armored Divisions in February 1945. One platoon had four at Remagen; the rest went by ones and twos.' });
  A('us_stuarts', 'us', 'armour', 'Light tank platoon (5)', 'division', 1, [['@uslt', 1, { of: 2, name: 'Light Section' }], ['@uslt', 1, { of: 3, name: 'Heavy Section' }]], [0, 0, 0, 1], { g: ['Light Tank Platoon'] });
  A('us_plt', 'us', 'infantry', 'Rifle platoon', 'battalion', 6, [['us_plhq', 1], ['us_rifle42', 3]], null, { sarm: INF, g: ['Rifle Platoon'], note: 'From the battalion’s other two companies: to go with the tanks, or behind the first wave.' });
  A('us_scouts', 'us', 'recon', 'I&R patrol', 'regiment', 2, [['us_recon', 1, { name: 'I&R Patrol' }]], [0, 0, 1, 2], { g: ['I&R Patrol', 'I&R Patrols'], note: 'The regiment’s intelligence and reconnaissance platoon.' });
  A('us_cavplt', 'us', 'recon', 'Cavalry platoon', 'division', 1, [['us_m8', 1, { of: 3, name: 'Armored cars' }], ['us_jeep', 1, { of: 3, name: 'Scout jeeps' }]], [0, 0, 0, 1], { g: ['Cavalry Platoon'] });
  A('us_snip', 'us', 'recon', 'Sniper team', 'company', 3, [['us_sniper', 1]], [1, 1, 1, 1], { g: ['Sniper Team', 'Sniper Teams'], note: 'One M1903A4 to a platoon by the table.' });
  A('us_can', 'us', 'guns', 'Cannon platoon (2)', 'regiment', 3, [['us_105', 2, { name: '105 mm' }]], null, { from: 19430715, g: ['Cannon Platoon', 'Cannon Company'], note: 'Six short 105s to the regiment.' });
  A('us_fo', 'us', 'other', 'Forward observer party', 'division', 1, [['us_fo', 1]], [1, 1, 1, 0], { g: ['Forward Observers'], note: 'The artillery sent one with each company in the line.' });
  A('us_aid', 'us', 'other', 'Aid men', 'battalion', 1, [['us_aid', 1]], null, { g: ['Aid Post'] });

  A('uk_mmg', 'uk', 'weapons', 'Vickers section (2)', 'division', 2, [['br_vickers', 2, { name: 'Vickers' }]], [0, 1, 1, 0], { g: ['MMG Section', 'MMG Platoon'], note: 'A platoon of four from the division’s machine gun battalion went to a rifle battalion in the line.' });
  A('uk_3in', 'uk', 'weapons', '3-inch mortar section (2)', 'battalion', 3, [['br_mortar3', 2, { name: '3-inch mortar' }]], [1, 1, 1, 0], { g: ['Mortar Section', 'Mortar Platoon'], note: 'The battalion’s mortar platoon had six.' });
  A('uk_6pdr', 'uk', 'at', '6-pounder', 'battalion', 6, [['br_6pdr', 1, { name: '6-pounder' }]], [0, 2, 1, 0], { g: ['6-pounder', 'Anti-Tank Section'], note: 'The battalion’s anti-tank platoon had six.' });
  A('uk_2pdr', 'uk', 'at', '2-pounder', 'division', 4, [['br_2pdr', 1, { name: '2-pounder' }]], [0, 2, 1, 0], { to: 19420831, sTo: 19420531, g: ['2-pounder', 'Anti-Tank Troop'], note: 'A troop of the anti-tank regiment.' });
  A('uk_17pdr', 'uk', 'at', '17-pounder', 'division', 4, [['br_17pdr', 1, { name: '17-pounder' }]], null, { g: ['17-pounder', '17-pounder Troop'], note: 'A troop of four from the division’s anti-tank regiment.' });
  A('uk_piat', 'uk', 'at', 'PIAT team', 'battalion', 2, [['br_piat', 1]], [0, 1, 0, 0], { g: ['PIAT Team', 'PIAT Teams'] });
  A('uk_re', 'uk', 'engineers', 'RE section', 'division', 3, [['br_sapper', 1, { name: 'RE Section' }]], [1, 0, 0, 0], { g: ['RE Section', 'RE Troop'], note: 'One field company of the Royal Engineers to a brigade.' });
  A('uk_sherman', 'uk', 'armour', 'Sherman troop (4)', 'corps', 4, [['br_sherman', 1, { of: 3, plus: 'firefly', name: 'Sherman Troop' }]], [1, 0, 1, 0], { from: 19430901, front: ['italy', 'west'], g: ['Sherman Troop'], note: 'Three Shermans and a Firefly from an armoured brigade; a squadron to a battalion attack.' });
  A('uk_cromwell', 'uk', 'armour', 'Cromwell troop (4)', 'division', 4, [['br_cromwell', 1, { of: 3, plus: 'firefly', name: 'Cromwell Troop' }]], null, { front: ['west'], g: ['Cromwell Troop'] });
  A('uk_churchill', 'uk', 'armour', 'Churchill troop (3)', 'corps', 5, [['@ukch', 1, { of: 3, name: 'Churchill Troop' }]], null, { from: 19430201, front: ['africa', 'italy', 'west'], g: ['Churchill Troop'] });
  A('uk_matilda', 'uk', 'armour', 'Infantry tank troop (3)', 'corps', 3, [['@uki', 1, { of: 3, name: 'Tank Troop' }]], [1, 0, 0, 0], { to: 19430531, front: ['france40', 'africa'], g: ['Tank Troop'] });
  A('uk_cruiser', 'uk', 'armour', 'Cruiser troop (3)', 'division', 4, [['@ukc', 1, { of: 3, name: 'Cruiser Troop' }]], [0, 0, 1, 0], { to: 19430531, front: ['africa'], g: ['Cruiser Troop'] });
  A('uk_m10', 'uk', 'armour', 'M10 troop (4)', 'division', 1, [['@ukm', 2, { of: 2, name: 'M10 Section' }]], null, { front: ['italy', 'west'], g: ['M10 Troop'] });
  A('uk_croc', 'uk', 'armour', 'Crocodile troop (3)', 'army', 1, [['br_croc', 1, { of: 3, name: 'Crocodiles' }]], null, { front: ['west'], g: ['Crocodile Troop'], note: 'The 79th Armoured Division’s flame tanks, lent for a day.' });
  A('uk_avre', 'uk', 'armour', 'AVRE troop (3)', 'army', 1, [['br_avre', 1, { of: 3, name: 'AVREs' }]], null, { front: ['west'], g: ['AVRE Troop'] });
  A('uk_wasp', 'uk', 'armour', 'Wasp section (2)', 'battalion', 3, [['br_wasp', 1, { name: 'Wasps' }]], null, { g: ['Wasp Section'], note: 'Six flame carriers to a battalion from August 1944.' });
  A('uk_plt', 'uk', 'infantry', 'Rifle platoon', 'battalion', 6, [['br_plhq', 1], ['@uksec', 3]], null, { sarm: INF, g: ['Rifle Platoon'], note: 'From the battalion’s other companies.' });
  A('uk_carriers', 'uk', 'recon', 'Carrier section (3)', 'battalion', 4, [['br_carrier', 1, { of: 3, name: 'Carriers' }]], [0, 0, 1, 1], { g: ['Carrier Section', 'Carrier Platoon'], note: 'The carrier platoon had thirteen, each with a Bren.' });
  A('uk_cars', 'uk', 'recon', 'Armoured car troop', 'corps', 1, [['br_daimler', 1, { of: 2, name: 'Armoured cars' }], ['br_dingo', 1, { of: 2, name: 'Scout cars' }]], [0, 0, 0, 1], { g: ['Armoured Car Troop'] });
  A('uk_snip', 'uk', 'recon', 'Sniper pair', 'battalion', 4, [['br_sniper', 1]], [1, 1, 1, 1], { g: ['Sniper Pair', 'Snipers'], note: 'Eight snipers in the battalion’s section.' });
  A('uk_25', 'uk', 'guns', '25-pounder', 'division', 4, [['br_25pdr', 1, { name: '25-pounder' }]], null, { g: ['25-pounder', '25-pounder Troop'], note: 'A troop of four over open sights, as at Tobruk.' });
  A('uk_aid', 'uk', 'other', 'Stretcher-bearers', 'battalion', 1, [['br_aid', 1]], null, { g: ['Stretcher-bearers'] });

  A('ger_smgs', 'ger', 'weapons', 'Heavy MG group (2)', 'battalion', 3, [['@smg', 2, { name: 's.M.G.-Trupp' }]], [1, 1, 1, 0], { g: ['s.M.G.-Gruppe', 's.M.G.-Zug'], note: 'The heavy company had six on the Lafette by 1944 (KStN 151n), the machine gun company twelve before.' });
  A('ger_8cm', 'ger', 'weapons', '8 cm mortar group (2)', 'battalion', 3, [['ger_mortar', 2, { name: '8 cm Trupp' }]], [1, 1, 1, 0], { g: ['Granatwerfergruppe', 'Granatwerferzug'], note: 'Six GrW 34 in the battalion (KStN 151n).' });
  A('ger_pak40', 'ger', 'at', '7.5 cm PaK 40', 'regiment', 3, [['ger_pak40', 1, { name: 'PaK 40' }]], [0, 2, 1, 0], { from: 19420401, g: ['PaK 40', 'Pak-Zug'], note: 'Three in the regiment’s 14th company, twelve more in the division.' });
  A('ger_pak38', 'ger', 'at', '5 cm PaK 38', 'regiment', 3, [['ger_pak38', 1, { name: 'PaK 38' }]], [0, 2, 1, 0], { to: 19421231, sTo: 19420630, g: ['PaK 38', 'Pak-Zug'] });
  A('ger_schreck', 'ger', 'at', 'Panzerschreck team', 'regiment', 4, [['ger_schreck', 1, { name: 'Panzerschreck' }]], [0, 1, 0, 0], { g: ['Panzerjagdtrupp', 'Panzerjagdtrupps'], note: 'The 14th company had thirty-six.' });
  A('ger_88', 'ger', 'at', '8.8 cm Flak', 'corps', 2, [['ger_flak88', 1, { name: '8.8 cm Flak' }]], null, { g: ['8.8 cm Flak'], note: 'Half a battery of four, lent by the Luftwaffe.' });
  A('ger_pak43', 'ger', 'at', '8.8 cm PaK 43', 'corps', 2, [['ger_pak43', 1, { name: 'PaK 43' }]], null, { g: ['8.8 cm PaK'] });
  A('ger_pion', 'ger', 'engineers', 'Engineer squad', 'division', 3, [['ger_pion42', 1, { name: 'Pioniergruppe' }]], [1, 0, 0, 0], { g: ['Pioniergruppe', 'Pionierzug'], note: 'The division’s Pionier battalion lent a platoon for an assault.' });
  A('ger_flamm', 'ger', 'engineers', 'Flamethrower team', 'division', 2, [['ger_flame', 1, { name: 'Flammenwerfer' }]], null, { g: ['Flammenwerfer'] });
  A('ger_stugs', 'ger', 'armour', 'Assault gun platoon (3)', 'corps', 2, [['@stug', 1, { of: 3, name: 'StuG-Zug' }]], [1, 0, 1, 0], { from: 19400510, sFrom: 19410101, front: ['france40', 'east', 'west', 'italy'], g: ['StuG-Zug'], note: 'One Zug of a Sturmgeschütz battery.' });
  A('ger_pz', 'ger', 'armour', 'Panzer platoon (5)', 'division', 2, [['@pz', 1, { of: 2, name: '1. Halbzug' }], ['@pz', 1, { of: 3, name: '2. Halbzug' }]], null, { sBy: { africa: [1, 0, 1, 0], france40: [1, 0, 1, 0] }, g: ['Panzerzug'], note: 'One Zug of a Panzer company.' });
  // (CITY-B, 25 Dec) `school`: the tanks of a training battalion. The Panzer III left the line units in March 1944 (`win` above) and stayed with the schools to the end: the type's own dates do not bind these,
  // and they are offered only where the map's own history lends them (`whenOf`, `lent`). Six Panzer III and two Panzer IV reached Knaust: of five, four and one
  A('ger_pzaus', 'ger', 'armour', 'Training tanks (5)', 'corps', 1, [['ger_pz3', 1, { of: 2, old: true, name: '1. Halbzug' }], ['ger_pz3', 1, { of: 2, old: true, plus: 'panzer4', name: '2. Halbzug' }]], null, { from: 19440401, to: 19450508, front: ['west'], school: true, g: ['Panzer-Kompanie Mielke'],
    note: 'A training company’s old tanks, sent to Kampfgruppe Knaust at Arnhem. Fifteen set out and eight arrived, six of them Panzer IIIs (mikesresearch.com, Panzer-Kompanie Mielke).' });
  A('ger_panth', 'ger', 'armour', 'Panther platoon (4)', 'division', 1, [['ger_panther', 2, { of: 2, name: 'Panther-Halbzug' }]], null, { g: ['Panther-Zug'] });
  A('ger_tigers', 'ger', 'armour', 'Tiger platoon (4)', 'army', 1, [['ger_tiger', 2, { of: 2, name: 'Tiger-Halbzug' }]], null, { g: ['Tiger-Zug'], note: 'Army troops: a Zug to a division’s main effort, when there were any.' });
  A('ger_pzjgs', 'ger', 'armour', 'Panzerjäger platoon (3)', 'division', 1, [['@pzj', 1, { of: 3, name: 'Panzerjäger' }]], null, { g: ['Panzerjäger-Zug'] });
  // (OOSTERBEEK, 26 Dec) the Jagdpanzer IV by name: `ger_pzjgs` gives a Hetzer or a Marder by the day, and at Neerpelt it was neither. Never suggested; only where a map or the player asks for it.
  // The roster's only Jagdpanzer IV is the long-gunned IV/70; which gun the ones before Valkenswaard had, the accounts read do not say
  A('ger_jgpz4s', 'ger', 'armour', 'Jagdpanzer IV platoon (3)', 'division', 1, [['ger_jagdpz4', 1, { of: 3, name: 'Jagdpanzer IV' }]], null, { front: ['west', 'east', 'italy'], g: ['Jagdpanzer-Zug'], note: 'Tank destroyers of a Panzer division. Eight or twelve, by the source, stood with Kampfgruppe Walther before Valkenswaard.' });
  A('ger_zug', 'ger', 'infantry', 'Rifle platoon', 'battalion', 6, [['ger_zugtrupp', 1], ['@gruppe', 3]], null, { sarm: INF, g: ['Schützenzug'], note: 'From the battalion’s other two companies.' });
  A('ger_vspl', 'ger', 'infantry', 'Volkssturm platoon', 'district', 3, [['ger_zugtrupp_fw', 1, { name: 'Zugtrupp' }], ['ger_vsturm', 3]], null, { front: ['west', 'east'], g: ['Volkssturm-Zug'], note: 'The street’s own old men and boys, put under whoever commanded there.' });
  A('ger_spaeh', 'ger', 'recon', 'Foot patrol', 'battalion', 2, [['ger_aufklarer', 1, { name: 'Spähtrupp' }]], [0, 0, 1, 2], { g: ['Spähtrupp', 'Spähtrupps'] });
  A('ger_pzspaeh', 'ger', 'recon', 'Armoured patrol (2)', 'division', 2, [['@spz', 1, { of: 2, name: 'Panzerspähwagen' }]], [0, 0, 0, 1], { g: ['Panzerspähtrupp'] });
  A('ger_snip', 'ger', 'recon', 'Sniper pair', 'battalion', 3, [['ger_sniper2', 1]], [1, 1, 1, 1], { g: ['Scharfschütze', 'Scharfschützen'] });
  A('ger_ig', 'ger', 'guns', '7.5 cm leIG 18', 'regiment', 4, [['ger_leig', 1, { name: 'leIG 18' }]], null, { g: ['leIG 18', 'Infanteriegeschütz-Zug'], note: 'The 13th company had six light infantry guns and two heavy.' });
  A('ger_sig', 'ger', 'guns', '15 cm sIG 33', 'regiment', 2, [['ger_sig33', 1, { name: 'sIG 33' }]], null, { g: ['sIG 33'] });
  A('ger_f20', 'ger', 'guns', '2 cm Flak 38', 'division', 3, [['ger_flak38', 1, { name: '2 cm Flak' }]], null, { g: ['2 cm Flak', 'Flak-Zug'] });
  A('ger_golds', 'ger', 'engineers', 'Goliath section', 'army', 1, [['ger_goliath', 1]], null, { g: ['Goliath-Trupp'] });
  A('ger_san', 'ger', 'other', 'Medical team', 'battalion', 1, [['ger_aid', 1]], null, { g: ['Sanitätstrupp'] });

  A('sov_max', 'sov', 'weapons', 'Maxim platoon (3)', 'battalion', 3, [['sov_maxim', 3, { name: 'Maxim' }]], [0, 1, 1, 0], { g: ['Pulemyotny Vzvod', 'Pulemyotnaya Rota'], note: 'Nine in the battalion’s machine gun company.' });
  A('sov_82', 'sov', 'weapons', '82 mm mortar platoon (3)', 'battalion', 3, [['sov_mortar', 3, { name: '82 mm' }]], [1, 1, 1, 0], { g: ['Minomyotny Vzvod', 'Minomyotnaya Rota'], note: 'Nine in the battalion’s mortar company.' });
  A('sov_ptr', 'sov', 'at', 'Anti-tank rifles (2)', 'battalion', 4, [['sov_ptrd', 2, { name: 'PTRD' }]], [0, 1, 1, 0], { g: ['Otdeleniye PTR', 'Vzvod PTR'], note: 'The battalion’s platoon had nine, the regiment’s company twenty-seven.' });
  A('sov_45', 'sov', 'at', '45 mm gun', 'battalion', 4, [['sov_45mm', 1, { name: '45 mm' }]], [1, 2, 1, 0], { g: ['45-mm Orudiye', 'Vzvod 45-mm Orudiy'], note: 'Two in the battalion’s platoon, more in the regiment’s battery.' });
  A('sov_zis', 'sov', 'at', '76 mm ZiS-3', 'division', 4, [['sov_zis3', 1, { name: 'ZiS-3' }]], [0, 1, 0, 0], { g: ['ZiS-3', 'Batareya ZiS-3'], note: 'A battery of four, often sited to fire over open sights.' });
  A('sov_sap', 'sov', 'engineers', 'Sapper squad', 'division', 3, [['sov_sapper', 1, { name: 'Sapyory' }]], [1, 1, 0, 0], { g: ['Sapyornoye Otd.', 'Sapyorny Vzvod'] });
  A('sov_t34s', 'sov', 'armour', 'T-34 platoon (3)', 'army', 3, [['@sovm', 1, { of: 3, name: 'Tanki' }]], [1, 0, 1, 0], { front: ['east'], g: ['Tankovy Vzvod'], note: 'From a tank brigade or regiment in infantry support.' });
  A('sov_t70s', 'sov', 'armour', 'Light tank platoon (3)', 'army', 2, [['@sovl', 1, { of: 3, name: 'Tanki' }]], [1, 0, 1, 0], { to: 19440131, sTo: 19410621, g: ['Lyogky Tankovy Vzvod'] });
  A('sov_heavy', 'sov', 'armour', 'Heavy tank platoon (2)', 'army', 2, [['@sovh', 1, { of: 2, name: 'Tanki' }]], null, { front: ['east'], g: ['Tyazhyoly Tankovy Vzvod'], note: 'From a breakthrough regiment.' });
  A('sov_sus', 'sov', 'armour', 'SU-76M battery (5)', 'division', 1, [['sov_su76', 1, { of: 2, name: '1-y Vzvod' }], ['sov_su76', 1, { of: 3, name: '2-y Vzvod' }]], null, { front: ['east'], g: ['Batareya SU-76'] });
  A('sov_isus', 'sov', 'armour', 'ISU-152 platoon (2)', 'army', 2, [['sov_isu152', 1, { of: 2, name: 'ISU-152' }]], null, { front: ['east'], g: ['Vzvod ISU-152'] });
  A('sov_plt', 'sov', 'infantry', 'Rifle platoon', 'battalion', 6, [['sov_plhq41', 1, { name: 'Komvzvod' }], ['@sovotd', 4]], null, { g: ['Strelkovy Vzvod'], note: 'From the battalion’s other two companies.' });
  A('sov_smgs', 'sov', 'infantry', 'Sub-machine gun platoon', 'regiment', 3, [['sov_plhq41', 1, { name: 'Komvzvod' }], ['sov_smg', 3]], null, { from: 19411012, sarm: INF, g: ['Avtomatchiki'], note: 'From the regiment’s company, or riding the tanks.' });
  A('sov_raz', 'sov', 'recon', 'Scout patrol', 'regiment', 2, [['sov_scout', 1, { name: 'Razvedchiki' }]], [0, 0, 1, 2], { g: ['Razvedchiki'] });
  A('sov_snip', 'sov', 'recon', 'Sniper pair', 'battalion', 3, [['sov_sniper', 1, { name: 'Snaypery' }]], [0, 1, 0, 1], { g: ['Snayperskaya Para', 'Snaypery'] });
  A('sov_san', 'sov', 'other', 'Sanitary section', 'battalion', 1, [['sov_aid', 1]], null, { g: ['Sanitarnoye Otd.'] });

  A('fr_mit', 'fr', 'weapons', 'Hotchkiss group (2)', 'battalion', 4, [['fr_hotch', 2, { name: 'Hotchkiss' }]], [0, 2, 1, 0], { g: ['Groupe de mitrailleuses', 'Section de mitrailleuses'], note: 'The battalion’s machine gun company had sixteen.' });
  A('fr_81', 'fr', 'weapons', '81 mm mortar', 'battalion', 4, [['fr_mort81', 1, { name: 'Mortier de 81' }]], [2, 2, 2, 0], { g: ['Mortier de 81', 'Groupe de mortiers'], note: 'Four Brandts in the battalion.' });
  A('fr_25', 'fr', 'at', 'Canon de 25', 'battalion', 4, [['fr_canon25', 1, { name: 'Canon de 25' }]], [0, 2, 1, 0], { g: ['Canon de 25', 'Section antichar'], note: 'Two in the battalion, twelve in the regiment.' });
  A('fr_47', 'fr', 'at', 'Canon de 47', 'division', 2, [['fr_canon47', 1, { name: 'Canon de 47' }]], [0, 1, 0, 0], { g: ['Canon de 47', 'Canons de 47'], note: 'The best anti-tank gun in France in 1940; eight to a division.' });
  A('fr_chars', 'fr', 'armour', 'Light tank section (3)', 'army', 3, [['@frl', 1, { of: 3, name: 'Section de chars' }]], [1, 0, 1, 0], { to: 19400625, g: ['Section de chars'] });
  A('fr_b', 'fr', 'armour', 'Char B section (3)', 'army', 1, [['fr_b1bis', 1, { of: 3, name: 'Chars B' }]], null, { g: ['Section de chars B'] });
  A('fr_somua', 'fr', 'armour', 'Somua peloton (5)', 'army', 1, [['fr_somua', 1, { of: 2, name: 'Patrouille' }], ['fr_somua', 1, { of: 3, name: 'Peloton' }]], null, { g: ['Peloton de Somua'] });
  A('fr_m4', 'fr', 'armour', 'Sherman section (5)', 'division', 2, [['fr_m4a2', 1, { of: 2, name: 'Patrouille' }], ['fr_m4a2', 1, { of: 3, name: 'Section' }]], [1, 0, 1, 0], { g: ['Section de chars'] });
  A('fr_m10s', 'fr', 'armour', 'M10 section (4)', 'division', 1, [['fr_m10', 2, { of: 2, name: 'M10' }]], [0, 1, 0, 0], { g: ['Section de M10'] });
  A('fr_plt', 'fr', 'infantry', 'Infantry section', 'battalion', 6, [['fr_chef40', 1], ['@frg', 3]], null, { sarm: INF, g: ['Section de voltigeurs'], note: 'From the battalion’s other companies.' });
  A('fr_75s', 'fr', 'guns', 'Canon de 75', 'division', 4, [['fr_75', 1, { name: 'Canon de 75' }]], null, { g: ['Canon de 75', 'Batterie de 75'], note: 'The old field gun, still a tank killer over open sights.' });
  A('fr_pan', 'fr', 'recon', 'Panhard patrol (2)', 'division', 2, [['fr_panhard', 1, { of: 2, name: 'Panhards' }]], [0, 0, 0, 1], { g: ['Patrouille de Panhards'] });
  A('fr_aid', 'fr', 'other', 'Stretcher-bearers', 'battalion', 1, [['fr_aid', 1]], null, { g: ['Brancardiers'] });

  A('it_b37', 'it', 'weapons', 'Breda 37 squad (2)', 'battalion', 4, [['it_breda37', 2, { name: 'Breda 37' }]], [1, 2, 1, 0], { g: ['Squadra mitragliatrici', 'Plotone mitragliatrici'], note: 'The battalion’s support weapons company had eight.' });
  A('it_47', 'it', 'at', '47/32 gun', 'regiment', 4, [['it_cannone47', 1, { name: 'Pezzo da 47' }]], [0, 2, 1, 0], { g: ['Pezzo da 47/32', 'Sezione da 47/32'], note: 'The regiment’s battery of eight, a pair or two to a battalion.' });
  A('it_m13', 'it', 'armour', 'M13/40 platoon (5)', 'division', 2, [['it_m1340', 1, { of: 2, name: 'Pattuglia' }], ['it_m1340', 1, { of: 3, name: 'Plotone' }]], [1, 0, 1, 0], { g: ['Plotone carri'] });
  A('it_sem', 'it', 'armour', 'Semovente section (2)', 'division', 2, [['it_semovente', 1, { of: 2, name: 'Semoventi' }]], [0, 1, 0, 0], { g: ['Sezione semoventi'] });
  A('it_plt', 'it', 'infantry', 'Rifle platoon', 'battalion', 6, [['it_plhq', 1], ['it_fuc40', 2, { name: 'Gruppo fucilieri' }], ['it_mitr40', 2, { name: 'Gruppo mitragl.' }]], null, { sarm: INF, g: ['Plotone fucilieri'] });
  A('it_san', 'it', 'other', 'Stretcher-bearers', 'battalion', 1, [['it_aid', 1]], null, { g: ['Portaferiti'] });

  A('jp_mg', 'jp', 'weapons', 'Type 92 section (2)', 'battalion', 4, [['jp_type92', 2, { name: 'Kikanjū' }]], [1, 2, 1, 0], { g: ['Kikanjū Buntai', 'Kikanjū Shōtai'], note: 'The battalion’s machine gun company had eight or twelve (TM-E 30-480).' });
  A('jp_47', 'jp', 'at', 'Type 1 47 mm', 'regiment', 4, [['jp_type1at', 1, { name: 'Sokushahō' }]], [0, 2, 0, 0], { g: ['Sokushahō', 'Sokushahō Shōtai'], note: 'The regimental anti-tank company had six guns, the 37 mm before 1942.' });
  A('jp_lunge', 'jp', 'at', 'Lunge mine team', 'battalion', 2, [['jp_lunge', 1]], [0, 1, 0, 0], { g: ['Nikuhaku-han'] });
  A('jp_tanks', 'jp', 'armour', 'Medium tank platoon (3)', 'division', 2, [['jp_chiha', 1, { of: 3, name: 'Chi-Ha' }]], [1, 0, 1, 0], { g: ['Sensha Shōtai'] });
  A('jp_plt', 'jp', 'infantry', 'Rifle platoon', 'battalion', 6, [['jp_plhq', 1], ['jp_rifle', 3], ['jp_gd', 1, { name: 'Tekidantō Buntai' }]], null, { sarm: INF, g: ['Hohei Shōtai'] });
  A('jp_aid', 'jp', 'other', 'Medics', 'battalion', 1, [['jp_aid', 1]], null, { g: ['Eiseihei'] });

  // ARMOUR COMES IN WHATEVER WAS LEFT. A platoon of tanks can be lent whole, by
  // halves (a Halbzug, a section, a pair) or, where a map's own history says so,
  // as an exact number: `attach: { ger_panth: 0.5 }` and `{ ger_panth: { tanks: 1 } }`.
  // A choice keeps it as a share of the platoon: 0.5 of a Zug of four is two.
  var HALF = { us: ['section', 'platoon', 'platoons'], uk: ['half-troop', 'troop', 'troops'], ger: ['Halbzug', 'Zug', 'Züge'], sov: ['pair', 'vzvod', 'vzvoda'],
    fr: ['patrouille', 'section', 'sections'], it: ['pattuglia', 'plotone', 'plotoni'], jp: ['pair', 'shōtai', 'shōtai'] };
  /** Vehicles in one of this attachment, 0 for anything but armour. */
  function vehiclesOf(a) {
    return !a || a.cat !== 'armour' ? 0 : a.els.reduce(function (n, e) { var o = e[2] || {}; return n + e[1] * ((o.of || ((TPL()[e[0]] || {}).men || [1]).length) + (o.plus ? 1 : 0)); }, 0);
  }
  /** How many tanks a choice asks for: { tanks: 3 }, or a share, where a half is a Halbzug (two of five, not two and a half). */
  function tanksIn(raw, size) {
    if (raw && typeof raw === 'object') return +raw.tanks || 0;
    var n = Math.max(0, +raw || 0), whole = Math.floor(n + 1e-9), part = n - whole;
    return whole * size + (Math.abs(part - 0.5) < 1e-6 ? halfOf(size) : Math.round(part * size));
  }
  function halfOf(size) { return size < 2 ? size : size === 3 ? 2 : Math.floor(size / 2); }
  /** The numbers of tanks the picker's − and + stop at: halves and wholes. */
  function ladder(a) {
    var s = vehiclesOf(a), h = halfOf(s), out = [0], i;
    for (i = 0; i < a.max; i++) { if (h < s) out.push(i * s + h); out.push((i + 1) * s); }
    return out;
  }
  function tankName(a, when) {
    var t = tmplOf(a.els[0], null, when && when.date, when && when.front);
    return t && TPL()[t] ? TPL()[t].name.replace(/ (Ausf|\(|Troika|Section|Battery|Troop).*$/, '') : 'tanks';
  }
  /** What is lent, in words: "Halbzug, 2 Panther", "2 platoons, 10 M4 Sherman". */
  function lentText(a, n, when) {
    var s = vehiclesOf(a), v = Math.round((+n || 0) * s), w = HALF[a.nat] || HALF.us;
    if (!s || !v) return '';
    if (v === 1) return 'One ' + tankName(a, when);
    if (s === 1) return v + ' ' + tankName(a, when);
    var tank = tankName(a, when), whole = Math.floor(v / s), rest = v % s;
    var what = !rest ? (whole === 1 ? w[1] : whole + ' ' + w[2]) : !whole ? (rest === halfOf(s) ? w[0] : 'a remnant') : whole + (whole === 1 ? ' ' + w[1] : ' ' + w[2]) + (rest === halfOf(s) ? ' and a ' + w[0] : ' and ' + rest);
    return what.charAt(0).toUpperCase() + what.slice(1) + ', ' + v + ' ' + tank;
  }
  // the name of half a platoon on the field
  function halfName(name) {
    return /zug$/.test(name) ? name.replace(/-?[Zz]ug$/, '-Halbzug') : /Zug$/.test(name) ? name.replace(/Zug$/, 'Halbzug') : /Platoon$/.test(name) ? name.replace(/Platoon$/, 'Section') : /Troop$/.test(name) ? name.replace(/Troop$/, 'Half-troop')
      : /Tankovy Vzvod$/.test(name) ? name.replace(/y? ?Tankovy Vzvod$/, function (m) { return m.charAt(0) === 'y' ? 'aya Tankovaya Para' : 'Tankovaya Para'; }) : /^(Section|Peloton) /.test(name) ? name.replace(/^(Section|Peloton) /, 'Patrouille ') : /^Plotone /.test(name) ? name.replace(/^Plotone /, 'Pattuglia ') : /Shōtai$/.test(name) ? name.replace(/Shōtai$/, 'Buntai') : name + ' (½)';
  }

  // What a lent tank or squad was on the day: the first of the list that had
  // arrived (its own window, and the third number where it stayed rare).
  var DAYS = {
    '@us': [['us_sherman', 'sherman'], ['us_m3lee', 'm3lee']],
    '@ustd': [['us_hellcat', 'hellcat', 19440901], ['us_m10', 'm10'], ['us_m3gmc', 'usm3gmc']],
    '@uslt': [['us_m24', 'usm24', 19450101], ['us_stuart', 'stuart']],
    '@uki': [['br_valentine', 'ukvalentine', 19420301], ['br_matilda', 'ukmatilda'], ['br_valentine', 'ukvalentine']],
    '@ukch': [['br_churchill', 'churchill', 19440606], ['br_churchill3', 'ukchurchill3']],
    '@ukc': [['br_crusader', 'ukcrusader'], ['us_stuart', 'stuart']],
    '@ukm': [['br_m10', 'ukm10'], ['us_m10', 'm10']],
    '@uksec': [['br_section'], ['br_section40']],
    '@smg': [['ger_smg', null, 19430101], ['ger_smg34']],
    '@stug': [['ger_stug', 'stug'], ['ger_stugb', 'gerstugb']],
    '@pz': [['ger_pz4', 'panzer4'], ['ger_pz3', 'panzer3'], ['ger_pz3f', 'gerpz3f'], ['ger_pz38t', 'gerpz38t']],
    '@pzj': [['ger_hetzer', 'hetzer'], ['ger_marder', 'marder'], ['ger_pzjg1', 'gerpzjg1']],
    '@spz': [['ger_puma', 'puma'], ['ger_222', 'sdkfz222']],
    '@gruppe': [['ger_gruppe44'], ['ger_gruppe42', null, 19430101], ['ger_gruppe40']],
    '@sovm': [['sov_t34', 't3485', 19440601], ['sov_t3476', 't3476']],
    '@sovl': [['sov_t70', 'sovt70'], ['sov_t60', 'sovt60'], ['sov_bt7', 'sovbt7'], ['sov_t26', 'sovt26']],
    '@sovh': [['sov_is2', 'is2'], ['sov_kv85', 'sovkv85'], ['sov_kv1s', 'sovkv1s'], ['sov_kv1', 'kv1']],
    '@sovotd': [['sov_rifle', null, 19421210], ['sov_otd41']],
    '@frl': [['fr_r35', 'frr35'], ['fr_h39', 'frh39']],
    '@frg': [['fr_groupe44', null, 19430901], ['fr_groupe40']],
  };
  function dayOf(key, date, front) {
    var L = DAYS[key] || [], T = TPL();
    for (var pass = 0; pass < 2; pass++) for (var i = 0; i < L.length; i++) {
      if (!T[L[i][0]]) continue;
      if (pass === 1 || ((!L[i][2] || !date || date >= L[i][2]) && existed(L[i][0], date, front))) return { t: L[i][0], u: L[i][1] || null };
    }
    return null;
  }

  // ===========================================================================
  // CHOOSING
  // ===========================================================================
  function frontOk(f, front) { return !f.front || !front || [].concat(f.front).indexOf(front) >= 0; }
  function formationOk(f, date, front) {
    if (!frontOk(f, front)) return false;
    if (!date) return true;
    if (date < f.from || (f.to && date > f.to)) return false;
    return !f.tanks || tanksOf(f, date, front).length > 0;
  }
  /** The tanks a formation could have had that day: [{ name, t, u }]. */
  function tanksOf(f, date, front, all) {
    var T = TPL();
    return (f.tanks || []).filter(function (k) { return T[k[1]] && (all || existed(k[1], date, front)); }).map(function (k) { return { name: k[0], t: k[1], u: k[2] }; });
  }
  /** An army's formations that were in the field that day; every one of them
   *  with `all` (no date limits), those of the day first. */
  function formationsFor(nat, when, all) {
    var date = when && when.date, front = when && when.front, out = [];
    ORDER_F.forEach(function (id) {
      var f = FORMATIONS[id];
      if (f.nat !== nat) return;
      var ok = formationOk(f, date, front);
      if (ok || all) out.push({ f: f, ok: ok });
    });
    // an army with nothing of its own that day (Italians in 1945) still has its companies
    if (!out.length) ORDER_F.forEach(function (id) { if (FORMATIONS[id].nat === nat) out.push({ f: FORMATIONS[id], ok: false }); });
    out.sort(function (a, b) { return (b.ok - a.ok) || ORDER_F.indexOf(a.f.id) - ORDER_F.indexOf(b.f.id); });
    return out.map(function (x) { return x.f; });
  }
  // the men who say what a unit is, against the ones every company has
  var TELL = { uspara: 'us_para', usranger: 'us_ranger', usmarine: 'us_marine', ukpara: 'uk_para', ukcommando: 'uk_cdo', ukcanadian: 'uk_can', ukpolish: 'uk_pol',
    gerfj: 'ger_fj', gerss: 'ger_ss', gergebirg: 'ger_geb', gerost: 'ger_ost', frlegion: 'fr_legion', frtirailleur: 'fr_tir', frmaquis: 'fr_maquis', itbersag: 'it_bers', jpsnlf: 'jp_snlf' };
  // WHO WAS THERE, on the maps of battles that say so themselves. A map may
  // carry its own (`hist122.forces`); these are the stock maps'. `name` is the
  // unit's own, and only where I am sure of it.
  var THERE = {
    // --- Normandy
    'Vierville Draw': { 1: { id: 'us_assault_44', name: 'Company A, 116th Infantry', att: { us_tanks: 1, us_eng: 2, us_fo: 1 } },
      2: { id: 'ger_gren_44', name: 'Grenadier-Regiment 726', att: { ger_pak43: 1, ger_smgs: 2, ger_8cm: 1, ger_snip: 1 } } },
    'Pointe du Hoc': { 1: { id: 'us_ranger_44', name: 'Company D, 2nd Rangers', att: { us_fo: 1 } } },
    'Purple Heart Lane': { 1: { id: 'us_para_42', name: 'Company H, 502nd PIR', att: { us_81: 1, us_hmg: 1, us_baz: 1, us_fo: 1 } }, 2: { id: 'ger_fj_44', name: 'Fallschirmjäger-Regiment 6' } },
    'Carentan Causeway': { 1: { id: 'us_para_42', name: '502nd Parachute Infantry', att: { us_81: 1, us_hmg: 1, us_baz: 1, us_fo: 1 } }, 2: { id: 'ger_fj_44', name: 'Fallschirmjäger-Regiment 6' } },
    'Bloody Gulch': { 1: { id: 'us_para_42', name: 'Company E, 506th PIR', att: { us_hmg: 1, us_81: 1, us_57: 1, us_tanks: 1, us_baz: 1, us_fo: 1 } },
      2: { id: 'ger_ss_44', name: 'SS-Panzergrenadier-Regiment 37', att: { ger_stugs: 1, ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
    'Villers-Bocage': { 1: { id: 'uk_cromwell_44', name: 'A Squadron, 4th CLY' }, 2: { id: 'ger_tiger_43', name: '2./schwere SS-Panzer-Abteilung 101', str: 0.43, att: { ger_zug: 2 } } },
    'Hill 192': { 1: { id: 'us_rifle_44', name: '38th Infantry, 2nd Division' }, 2: { id: 'ger_fj_44', name: 'Fallschirmjäger-Regiment 5' } },
    'Martinville Ridge': { 1: { id: 'us_rifle_44', name: '116th Infantry, 29th Division' }, 2: { id: 'ger_fj_44', name: 'Fallschirmjäger-Regiment 9' } },
    'Saint-Lô: the Ruins': { 1: { id: 'us_rifle_44', name: 'Task Force C, 29th Division' }, 2: { id: 'ger_fj_44' } },
    'Cobra Breach': { 1: { id: 'us_armd_43', name: '36th Armored Infantry, 3rd Armored', att: { us_tanks: 2, us_eng: 1, us_81: 1, us_fo: 1 } },
      2: { id: 'ger_pzgren_gp', name: 'Panzer-Lehr-Division', str: 0.4, att: { ger_panth: 0.5, ger_pak40: 1, ger_smgs: 1, ger_snip: 1 } } },
    'Cobra: the Breakout': { 1: { id: 'us_armd_43', name: '41st Armored Infantry, 2nd Armored', att: { us_tanks: 2, us_eng: 1, us_81: 1, us_fo: 1 } } },
    'Hill 314, Mortain': { 1: { id: 'us_rifle_44', name: 'Company E, 120th Infantry', att: { us_hmg: 2, us_81: 1, us_57: 1, us_baz: 1, us_snip: 1, us_fo: 1 } }, 2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Das Reich' } },
    'Hill 112': { 1: { id: 'uk_rifle_44', name: '4th Somerset Light Infantry', att: { uk_churchill: 1, uk_mmg: 1, uk_3in: 1, uk_snip: 1 } },
      2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Frundsberg', att: { ger_tigers: 1, ger_smgs: 1, ger_8cm: 1, ger_pak40: 1, ger_snip: 1 } } },
    'Bourguébus Ridge': { 1: { id: 'uk_sherman_44', name: '3rd Royal Tank Regiment' }, 2: { id: 'ger_ss_44', name: 'Leibstandarte', att: { ger_panth: 1, ger_88: 1, ger_pak40: 2, ger_snip: 1 } } },
    'Carpiquet Airfield': { 1: { id: 'uk_can_44', name: 'Royal Winnipeg Rifles' }, 2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Hitlerjugend', att: { ger_88: 1, ger_smgs: 1, ger_8cm: 1, ger_pak40: 1, ger_snip: 1 } } },
    'Colombelles Steelworks': { 1: { id: 'uk_can_44', name: 'Régiment de la Chaudière' } },
    'Chambois Corridor': { 1: { id: 'uk_pol_44', name: '10th Dragoons, 1st Polish Armoured' } },
    'Hill 262 — the Mace': { 1: { id: 'uk_pol_44', name: 'Podhalian Rifles, 1st Polish Armoured', att: { uk_sherman: 2, uk_mmg: 1, uk_6pdr: 1, uk_snip: 1 } }, 2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Das Reich', att: { ger_panth: 1, ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
    'Merville Battery': { 1: { id: 'uk_para_44', name: '9th Parachute Battalion', att: { uk_re: 1, uk_piat: 1, uk_snip: 1 } }, 2: { id: 'ger_gren_44', name: 'Artillerie-Regiment 1716', att: { ger_f20: 1, ger_smgs: 1 } } },
    'Pegasus Bridge': { 1: { id: 'uk_airl_44', name: 'D Company, 2nd Ox & Bucks', att: { uk_re: 2, uk_piat: 1 } }, 2: { id: 'ger_gren_44', name: 'Grenadier-Regiment 736' } },
    // --- Holland, the Ardennes, the Rhine
    'Arnhem Bridge': { 1: { id: 'uk_para_44', name: 'A Company, 2 PARA', att: { uk_6pdr: 2, uk_mmg: 1, uk_3in: 1, uk_re: 1, uk_piat: 1, uk_snip: 1 } }, 2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Hohenstaufen' } },
    'Oosterbeek Perimeter': { 1: { id: 'uk_para_44', name: '10th Parachute Battalion', att: { uk_6pdr: 2, uk_17pdr: 1, uk_mmg: 1, uk_3in: 1, uk_piat: 1, uk_snip: 1 } }, 2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Hohenstaufen' } },
    'Driel and the Ferry': { 1: { id: 'uk_para_44', name: 'Polish Parachute Company' } },
    'The Waal Crossing': { 1: { id: 'us_para_44', name: 'Company H, 504th PIR', att: { us_eng: 1, us_81: 1, us_fo: 1 } } },
    'Nijmegen Road Bridge': { 1: { id: 'uk_rifle_44', name: 'Grenadier Guards', att: { uk_sherman: 2, uk_3in: 1, uk_snip: 1 } }, 2: { id: 'ger_ss_44', name: 'Kampfgruppe Euling', att: { ger_88: 1, ger_pak40: 1, ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
    'Elst — the Island': { 1: { id: 'uk_rifle_44', name: '5th Duke of Cornwall’s Light Infantry' }, 2: { id: 'ger_ss_44', name: 'SS-Panzer-Division Frundsberg' } },
    'Valkenswaard Road': { 1: { id: 'uk_sherman_44', name: '2nd Irish Guards', att: { uk_plt: 2, uk_3in: 1 } }, 2: { id: 'ger_fj_44', name: 'Kampfgruppe Walther', att: { ger_pak40: 2, ger_schreck: 2, ger_smgs: 1, ger_8cm: 1 } } },
    'Son Bridge': { 1: { id: 'us_para_44', name: '506th Parachute Infantry' } }, 'Best': { 1: { id: 'us_para_44', name: '502nd Parachute Infantry' } },
    'Groesbeek Heights': { 1: { id: 'us_para_44', name: '508th Parachute Infantry', att: { us_57: 1, us_hmg: 1, us_81: 1, us_baz: 1, us_fo: 1 } } },
    'Hell\'s Highway': { 1: { id: 'us_para_44', name: '501st Parachute Infantry' } },
    'Noville': { 1: { id: 'us_para_44', name: 'Company B, 506th PIR', att: { us_tanks: 1, us_tds: 1, us_hmg: 1, us_baz: 1, us_fo: 1 } }, 2: { id: 'ger_pzgren_gp', name: '2. Panzer-Division', att: { ger_panth: 1, ger_smgs: 1, ger_8cm: 1, ger_pion: 1, ger_snip: 1 } } },
    'Remagen — the Ludendorff Bridge': { 1: { id: 'us_armd_43', name: 'Company A, 27th AIB', att: { us_persh: 4, us_eng: 1, us_81: 1, us_fo: 1 } }, 2: { id: 'ger_vsturm_45', att: { ger_f20: 2, ger_pion: 1, ger_smgs: 1 } } },
    // (the map's own `hist122.forces` wins over this row; the two are kept the same by tools/test_round122_cologne.js)
    'Cologne, March 1945': { 1: { id: 'us_armd_43', n: 0, ride: false, off: { 3: 1, 4: 1 }, name: '36th Armored Infantry with tanks of the 32nd Armored', att: { us_tanks: 1.4, us_persh: 1, us_eng: 1, us_81: 1, us_fo: 1 } },
      2: { id: 'ger_vg_44', n: 0, str: 0.6, off: { 0: 1, 3: 1, 4: 1 }, lost: { '1:1': 1, '1:2': 1, '5:1': 1, '5:2': 1 }, name: 'Volksgrenadiers and 9. Panzer remnants', att: { ger_vspl: 1, ger_panth: 0.25, ger_schreck: 2, ger_pak40: 1 } } },
    // --- Italy and Africa
    'Monte Cassino': { 1: { id: 'uk_pol_44', name: '3rd Carpathian Rifle Division' }, 2: { id: 'ger_fj_44', name: '1. Fallschirmjäger-Division' } },
    'Ortona': { 1: { id: 'uk_can_44', name: 'Loyal Edmonton Regiment', att: { uk_sherman: 1, uk_6pdr: 1, uk_re: 1, uk_3in: 1, uk_snip: 1 } }, 2: { id: 'ger_fj_44', name: 'Fallschirmjäger-Regiment 3' } },
    'The Abbey Hill': { 2: { id: 'ger_fj_44', name: '1. Fallschirmjäger-Division' } },
    'The Rapido': { 1: { id: 'us_rifle_43', name: '141st Infantry, 36th Division', att: { us_eng: 2, us_hmg: 1, us_81: 1, us_snip: 1, us_fo: 1 } }, 2: { id: 'ger_pzgren_mot', name: '15. Panzergrenadier-Division' } },
    'Salerno — the Beach': { 1: { id: 'us_rifle_43', name: '143rd Infantry, 36th Division' }, 2: { id: 'ger_pzgren_gp', name: '16. Panzer-Division', att: { ger_pz: 1, ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
    'San Pietro': { 1: { id: 'us_rifle_43', name: '143rd Infantry, 36th Division' }, 2: { id: 'ger_pzgren_mot', name: '29. Panzergrenadier-Division' } },
    'Anzio — the Wadis': { 1: { id: 'us_rifle_43', name: 'Company E, 157th Infantry' }, 2: { id: 'ger_gren_44', name: '715. Infanterie-Division' } },
    'The Argenta Gap': { 1: { id: 'uk_rifle_44' } },
    'El Alamein': { 1: { id: 'uk_rifle_40', name: '51st Highland Division' } }, 'Bir Hakeim': { 1: { id: 'fr_legion_42', name: '13e DBLE' }, 2: { id: 'it_fuc_40', name: 'Divisione Trieste' } },
    'Longstop Hill': { 1: { id: 'uk_rifle_44', name: '8th Argylls', att: { uk_churchill: 1, uk_mmg: 1, uk_3in: 1, uk_re: 1, uk_snip: 1 } }, 2: { id: 'ger_geb_43', name: 'Gebirgsjäger-Regiment 756' } },
    'Takrouna': { 1: { id: 'uk_rifle_44', name: '28th (Maori) Battalion' }, 2: { id: 'it_fuc_40', name: 'Divisione Trieste' } }, 'Takrouna — the Climb': { 1: { id: 'uk_rifle_44', name: '28th (Maori) Battalion' }, 2: { id: 'it_fuc_40', name: 'Divisione Trieste' } },
    'Kasserine Pass': { 1: { id: 'us_rifle_42', name: '26th Infantry, 1st Division' }, 2: { id: 'ger_pzgren_mot', name: 'Panzergrenadier-Regiment Afrika' } },
    'Sidi Rezegh': { 1: { id: 'uk_rifle_40', name: '1st King’s Royal Rifle Corps', att: { uk_cruiser: 2, uk_carriers: 1, uk_3in: 1, uk_25: 2 } }, 2: { id: 'ger_rifle_40', name: 'Afrika-Division', att: { ger_88: 1, ger_pz: 1, ger_smgs: 1, ger_8cm: 1 } } },
    'Alam Halfa Ridge': { 1: { id: 'uk_cruiser_41', tank: 'br_grant', name: '22nd Armoured Brigade', att: { uk_6pdr: 3, uk_plt: 1, uk_mmg: 1 } }, 2: { id: 'ger_pz_41', name: '21. Panzer-Division', att: { ger_pz: 1, ger_zug: 1, ger_8cm: 1 } } },
    'Tobruk — the Perimeter': { 1: { id: 'uk_rifle_40', name: '2/24th Australian Battalion' }, 2: { id: 'ger_rifle_40', name: '15. Panzer-Division', att: { ger_pz: 1, ger_pion: 1, ger_flamm: 1, ger_smgs: 1, ger_8cm: 1 } } },
    // --- the East
    'Brest Fortress': { 1: { id: 'sov_rifle_41', name: '333rd Rifle Regiment' }, 2: { id: 'ger_rifle_40', name: '45. Infanterie-Division' } }, 'Yelnya Salient': { 1: { id: 'sov_rifle_41', name: '100th Rifle Division' } },
    'Volokolamsk Highway': { 1: { id: 'sov_rifle_41', name: '1075th Rifle Regiment' }, 2: { id: 'ger_rifle_40', name: '2. Panzer-Division', att: { ger_pz: 1, ger_pion: 1, ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
    'Stalingrad Factory': { 1: { id: 'sov_storm_42', name: '138th Rifle Division' }, 2: { id: 'ger_pion_42', name: 'Pionier-Bataillon 305' } },
    'The Grain Elevator': { 1: { id: 'sov_rifle_41', name: '35th Guards Rifle Division', str: 0.6, att: { sov_max: 1, sov_ptr: 1, sov_snip: 1 } }, 2: { id: 'ger_rifle_40', name: '94. Infanterie-Division' } },
    'Pavlov’s House': { 1: { id: 'sov_storm_42', name: '42nd Guards Rifle Regiment' } },
    'Kotelnikovo': { 2: { id: 'ger_pz_43', tank: 'ger_pz3', name: 'Panzer-Regiment 11, 6. Panzer-Division', att: { ger_zug: 2, ger_pz: 1, ger_snip: 1 } } },
    'Kursk Steppe': { 1: { id: 'sov_t34_43' }, 2: { id: 'ger_pz_43' } },
    'Prokhorovka': { 1: { id: 'sov_t34_43', name: '32nd Tank Brigade', att: { sov_t34s: 2, sov_t70s: 2, sov_smgs: 1 } },
      2: { id: 'ger_pz_43', name: 'SS-Panzer-Regiment 1', str: 0.41, att: { ger_tigers: 1, ger_zug: 1, ger_pak40: 1, ger_smgs: 1 } } },
    'Oboyan Road': { 1: { id: 'sov_rifle_43', name: '3rd Mechanized Corps', att: { sov_t34s: 1, sov_max: 1, sov_82: 1, sov_ptr: 1, sov_45: 2, sov_zis: 1, sov_sap: 1 } },
      2: { id: 'ger_pzgren_gp', name: 'Panzergrenadier-Division Großdeutschland', att: { ger_panth: 1, ger_stugs: 1, ger_pion: 1, ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
    'Narva — the Blue Hills': { 2: { id: 'ger_ss_44', name: 'SS-Division Nordland' } }, 'Seelow Heights': { 1: { id: 'sov_rifle_44', name: '8th Guards Army' } },
    'Berlin — the Zoo Flak Tower': { 1: { id: 'sov_storm_45' }, 2: { id: 'ger_vsturm_45' } },
    // --- France, 1940
    'Hannut': { 1: { id: 'fr_somua_40', name: '2e Régiment de Cuirassiers' }, 2: { id: 'ger_pz_40', name: '4. Panzer-Division' } },
    'Gembloux Gap': { 1: { id: 'fr_volt_40', name: '2e Régiment de tirailleurs marocains' }, 2: { id: 'ger_pz_40', name: '4. Panzer-Division' } },
    'Sedan — the Bulson Ridge': { 1: { id: 'fr_volt_40', name: '213e Régiment d’infanterie' }, 2: { id: 'ger_rifle_40', name: 'Infanterie-Regiment Großdeutschland', att: { ger_pz: 1, ger_pion: 1, ger_smgs: 1, ger_8cm: 1 } } },
    'Stonne': { 1: { id: 'fr_volt_40', name: '51e Régiment d’infanterie', att: { fr_b: 1, fr_81: 2 } }, 2: { id: 'ger_rifle_40', name: 'Infanterie-Regiment Großdeutschland', att: { ger_pz: 1, ger_smgs: 1, ger_8cm: 1 } } },
    'Montcornet': { 1: { id: 'fr_b1_40', name: '46e Bataillon de chars de combat' }, 2: { id: 'ger_rifle_40', name: '1. Panzer-Division', att: { ger_88: 1, ger_smgs: 1, ger_8cm: 1 } } },
    'Abbeville Bridgehead': { 1: { id: 'fr_b1_40', name: '47e Bataillon de chars de combat', att: { fr_plt: 2, fr_81: 1 } }, 2: { id: 'ger_rifle_40', name: '57. Infanterie-Division', att: { ger_88: 1, ger_smgs: 1, ger_8cm: 1 } } },
    'Arras': { 1: { id: 'uk_itank_41', name: '7th Royal Tank Regiment', att: { uk_plt: 2 } }, 2: { id: 'ger_rifle_40', name: '7. Panzer-Division', att: { ger_88: 2, ger_smgs: 1, ger_8cm: 1 } } },
    'The Dunkirk Perimeter': { 1: { id: 'uk_rifle_40', name: 'B Company, 1st East Lancashires' } },
    'Saumur — the Cadets': { 1: { id: 'fr_volt_40', name: 'Cadets of the Cavalry School' }, 2: { id: 'ger_rifle_40', name: '1. Kavallerie-Division' } },
    // --- the Pacific and Mongolia
    'Betio — Red Beach 2': { 1: { id: 'us_marine_43', name: 'Company E, 2nd Marines' }, 2: { id: 'jp_snlf_42', name: '7th Sasebo SNLF' } },
    'Edson\'s Ridge': { 1: { id: 'us_marine_42', name: '1st Marine Raider Battalion' }, 2: { id: 'jp_b_41', name: '124th Infantry Regiment' } },
    'Peleliu — Bloody Nose Ridge': { 1: { id: 'us_marine_44', name: '1st Marines' }, 2: { id: 'jp_b_41', name: '2nd Infantry Regiment' } }, 'Khalkhin Gol': { 2: { id: 'jp_b_41', name: '23rd Division' } },
  };
  /** The choice a map makes for a side: its own history's, or the stock maps'
   *  above, or none. Its date limits are the map's own. */
  function thereOf(map, team, when) {
    var h = map && map.hist122 && map.hist122.forces && map.hist122.forces[team], w = h || (map && THERE[map.name] && THERE[map.name][team]);
    if (h && h.length) w = h[0];                              // several companies: the first is the one to choose
    var c = w ? clean(w, when) : null;
    if (c) c.sized = w.n != null || !!w.size;                 // it says how much of it was there; otherwise the map's own numbers do
    return c;
  }

  /** The formation most like what the map gave this side: the troops who tell
   *  first (parachutists, Marines, the SS), then tanks against foot, then the
   *  plain company of the day. */
  function defaultFormation(nat, when, units, team, map, type) {
    if (!when || !when.date) when = { date: 19440715, front: null };      // a field of no year: the middle of 1944
    var list = formationsFor(nat, when).filter(function (f) { return formationOk(f, when && when.date, when && when.front); });
    if (!list.length) list = formationsFor(nat, when);
    if (!list.length) return null;
    var c = {}, foot = 0, tanks = 0, best = null, bs = -1e9;
    (units || []).forEach(function (u) {
      if (u.alive === false || (team != null && u.team !== team)) return;
      c[u.type] = (c[u.type] || 0) + 1;
      if (u.def && u.def.vehicle) tanks++; else foot++;
    });
    var b = (map && map.brief) || {}, about = [map && map.name, b.op].join(' '), brief = [b.situation, b.mission, b.intel].join(' ');
    list.forEach(function (f, i) {
      var s = -i * 0.01, id = f.id;
      if (f.kind === 'infantry') s += 1;                       // a company of foot is what most battles were
      if (f.kind === 'airborne') s += 0.4;
      if (f.kind === 'armour' && !/light|_td_|pzm|pzjg|t70|stug|_su_|semo/.test(id) && (tanks > foot * 0.9 || (type === 'armour' && tanks))) s += 2;
      if (f.kind === 'recon' || f.kind === 'engineers') s -= 0.5;
      if (/storm/.test(id)) s += /Stalingrad|Pavlov|Elevator|Berlin|BERLIN|STALINGRAD/.test(about) ? 3 : -2;
      if (/penal|smg_43|ost_44|vsturm|maquis|airl|assault_44|ranger|_cdo_|_can_|_pol_|_ss_|_fj_|_geb_|_marine_|_bers_|_snlf_/.test(id)) s -= 1.5;   // only when the men, or the place, say so
      if (id === 'us_assault_44' && /Omaha|Utah/.test(b.place || '')) s += 4;
      if (id === 'uk_can_44' && /Canadian/.test(brief)) s += 2.6;
      for (var t in TELL) if (c[t] && id.indexOf(TELL[t]) === 0) { var share = c[t] / Math.max(1, foot); if (share >= 0.2) s += 2 + 3 * share; }
      if (id === 'sov_guards_43' || id === 'sov_rifle_44') s -= 0.3;
      if (id === 'ger_pzgren_gp') s += c.gerhalftrack >= 2 ? 1.2 : -0.5;
      if (id === 'us_armd_43') s += c.ushalftrack >= 2 ? 1.2 : -0.5;
      if (id === 'ger_pzgren_mot') s -= 0.6;
      if (id === 'ger_vg_44') s += when.date >= 19441101 ? ((c.gervolks || 0) > (c.gergren || 0) ? 1 : 0.2) : -0.5;   // the first divisions came up that autumn
      if (id === 'ger_pion_42' && (c.gerengineer || 0) >= 4) s += 1.2;
      if (s > bs) { bs = s; best = f; }
    });
    return best ? best.id : list[0].id;
  }

  /** The attachments an army could call on that day. */
  function attachmentsFor(nat, when, all) {
    var date = when && when.date, front = when && when.front;
    return ORDER_A.map(function (id) { return ATTACH[id]; }).filter(function (a) {
      return a.nat === nat && (all || attachOk(a, date, front)) && (!a.school || !!(when && when.lent && when.lent.indexOf(a.id) >= 0));
    });
  }
  function attachOk(a, date, front) {
    if (!frontOk(a, front)) return false;
    if (date && ((a.from && date < a.from) || (a.to && date > a.to))) return false;
    if (a.school) return true;
    return a.els.every(function (e) {
      return e[0].charAt(0) === '@' ? (DAYS[e[0]] || []).some(function (L) { return existed(L[0], date, front); }) : existed(e[0], date, front);
    });
  }
  /** What the role asks for: engineers and tanks to an attacker, anti-tank
   *  guns and machine guns to a defender. { attachment: count }. `o` is what the
   *  map's own men say of the place: { own, foe: the armoured vehicles it gave
   *  this side and the other, type: the mission }. No tanks are suggested where
   *  it had none (nobody drove a Sherman to Pegasus Bridge), nor anti-tank guns
   *  against an army that came on foot; an armoured clash has tanks on both sides. */
  var ROLE_COL = { attack: 0, breakout: 0, relieve: 0, pursue: 0, raid: 0, encircle: 0, defend: 1, garrison: 1, guard: 1, delay: 1, ambush: 1, meet: 2, column: 2, recon: 3, screen: 3 };
  function suggest(formationId, role, when, o) {
    var f = FORMATIONS[formationId], out = {}, front = when && when.front, clash = !!o && o.type === 'armour';
    if (!f) return out;
    o = o || {};
    var arm = f.kind === 'armour' || f.kind === 'recon', col = ROLE_COL[role] == null ? 2 : ROLE_COL[role];
    attachmentsFor(f.nat, when, false).forEach(function (a) {
      var row = (a.sBy && a.sBy[front]) || a.s, n = arm && a.sarm ? a.sarm[col] : arm && (a.cat === 'armour' || a.cat === 'recon') ? 0 : row[clash && a.cat === 'armour' ? 0 : col];
      if (when && when.date && ((a.sTo && when.date > a.sTo) || (a.sFrom && when.date < a.sFrom))) n = 0;      // offered longer than it is suggested
      if (!clash && ((a.cat === 'armour' && o.own === 0) || (a.cat === 'at' && o.foe === 0))) n = 0;
      if (n) out[a.id] = Math.min(n, a.max);
    });
    return out;
  }

  // AN ATTACK COMES WITH ITS BATTALION. One company sent at another is no attack. The missions bring a computer's attacker
  // up to the odds of the engagement by repeating its own sections, but a force of formations is taken as it was chosen,
  // so its second wave is chosen here, where the player can see it and change it: platoons of the battalion's other
  // companies first, then a second platoon of the tanks it already has.
  // HOW MUCH OF IT IS HERE. `n` of a choice is the number of its platoons on the field: 0 is the whole company, 1 is a
  // reinforced platoon (the platoon with its share of the company's machine guns, mortars and launchers), and from two the
  // company's headquarters comes with them. The stock maps field 18 to 82 men in all, which is a platoon a side.
  /** Which of a formation's parts are its platoons, by index. */
  function lineOf(f) {
    var a = f.kind === 'armour' || f.kind === 'recon' ? ['armour', 'recon', 'infantry'] : ['infantry', 'engineers'], out = [];
    f.parts.forEach(function (p, i) { if (a.indexOf(p.arm) >= 0 && !((f.kind === 'armour' || f.kind === 'recon') && i === 0)) out.push(i); });
    if (f.kind === 'armour') { var t = out.filter(function (i) { return f.parts[i].arm === 'armour'; }); if (t.length) out = t; }
    return out;
  }
  /** What of a company's attachments goes with one or two of its platoons: a section of the tanks, one gun, one squad of
   *  engineers. The battalion's mortars stay where they are; they are the fire support. */
  function shareAtt(att, n) {
    var out = {}, T = TPL();
    for (var k in att) {
      var a = ATTACH[k], v = +att[k] || 0, size = a ? vehiclesOf(a) : 0, t = a && T[a.els[0][0]];
      if (!a || !v) continue;
      if (size) v = size === 1 ? Math.min(v, 2 * n) : Math.min(v, n === 1 ? halfOf(size) / size : 1);
      else if (t && t.cat === 'mortar' && n === 1) v = 0;
      else v = Math.min(Math.round(v), n);
      if (v) out[k] = v;
    }
    return out;
  }
  function headsOf(c, when, all) { var s = 0; build(c, when, all).forEach(function (g) { g.squads.forEach(function (q) { if (q.on) s += q.men.length; }); }); return s; }
  /** Cut a choice to a place whose own force weighs `want`: as many of its platoons, with their share of `att`, as come to
   *  a fair size for it, and never less than one platoon. Sets `n` and `att`. */
  function fit(c, att, want, when) {
    var f = FORMATIONS[c.id], N = lineOf(f).length, W = Math.max(want, 45), cap = W * (f.kind === 'armour' ? 2.1 : 1.7);       // a tank weighs four men and takes the room of one
    var foot = function (a) { var o = {}; for (var k in a) if (ATTACH[k] && ATTACH[k].cat === 'infantry') o[k] = a[k]; return o; };
    if (N < 2) { c.n = 0; c.att = weigh(Object.assign({}, c, { att: att }), when) > cap ? shareAtt(att, 1) : att; return c; }
    for (var n = N; n >= 1; n--) {
      c.n = n === N ? 0 : n; c.att = {};
      if (n > 1 && weigh(c, when) > W * 1.35) continue;
      var tries = n === N ? [att, shareAtt(att, 1)] : n > 1 ? [shareAtt(att, n), shareAtt(att, 1)] : [shareAtt(att, 1)];
      if (f.kind === 'armour') tries.splice(tries.length, 0, foot(shareAtt(att, 1)));                          // before a troop is left behind, the guns are
      for (var i = 0; i < tries.length; i++) { c.att = tries[i]; if (n === 1 || weigh(c, when) <= cap) return c; }
    }
    return c;
  }
  /** A force as the missions weigh one: a man or a gun is one, an armoured vehicle four. */
  function weigh(c, when, all) {
    var T = TPL(), s = 0;
    build(c, when, all).forEach(function (g) { g.squads.forEach(function (q) { if (q.on) s += q.men.length * (q.veh && T[q.t].cat !== 'transport' ? 4 : 1); }); });
    return s;
  }
  /** Bring choice `c` up to `want` (in `weigh`'s units) with no more than `room` more on the field: the company's own other
   *  platoons first. Returns the platoons added. `c.wave` = { n, att }: what was there before them, so that `build` can say
   *  which platoons are the second wave (they stand behind the first, and wait for it). */
  function wave(c, want, when, room) {
    var f = c && FORMATIONS[c.id], n = 0, inf = null, arm = null;
    if (!f) return 0;
    delete c.wave;
    var N = lineOf(f).length, h0 = headsOf(c, when), before = { n: c.n || N, att: Object.assign({}, c.att) };
    if (room == null) room = 1e9;
    attachmentsFor(f.nat, when, false).forEach(function (a) { if (a.cat === 'infantry' && !inf) inf = a; if (a.cat === 'armour' && c.att[a.id] && !arm) arm = a; });
    // whole platoons: one that does not fit the field, or that would carry the force further past the odds than it is short of them, stays behind
    var add = function (up, back) { var was = weigh(c, when); up(); if (headsOf(c, when) - h0 > room || weigh(c, when) - want > want - was) { back(); return false; } n++; return true; }, short = function () { return weigh(c, when) < want * 0.95; };
    while (c.n && short()) { var was = c.n; if (!add(function () { c.n = was + 1 >= N ? 0 : was + 1; }, function () { c.n = was; })) break; }
    while (!c.n && inf && short() && (c.att[inf.id] | 0) < inf.max) { if (!add(function () { c.att[inf.id] = (c.att[inf.id] | 0) + 1; }, function () { if (!--c.att[inf.id]) delete c.att[inf.id]; })) break; }
    if (arm && short() && c.att[arm.id] + 1 <= arm.max) { var had = c.att[arm.id]; add(function () { c.att[arm.id] = had < 1 ? 1 : had + 1; }, function () { c.att[arm.id] = had; }); }
    if (n) c.wave = before;
    return n;
  }

  // ===========================================================================
  // BUILDING — a choice made into platoons and squads
  // ===========================================================================
  function tmplOf(e, tank, date, front) {
    if (e[0] === '@') return tank ? tank.t : null;
    if (e[0].charAt(0) === '@') { var d = dayOf(e[0], date, front); return d ? d.t : null; }
    return e[0];
  }
  /** The types of one squad of an element, with the tank of the day. */
  function menOf(e, tank, date, front) {
    var T = TPL(), o = e[2] || {}, t = tmplOf(e, tank, date, front), u = null;
    if (!t || !T[t]) return [];
    if (!o.of) return T[t].men.slice();
    if (e[0] === '@') u = tank.u; else if (e[0].charAt(0) === '@') u = dayOf(e[0], date, front).u;
    var out = [], one = u || T[t].men[0];
    for (var i = 0; i < o.of; i++) out.push(one);
    if (o.plus) out.push(inWindow(W[o.plus], date, front) && t !== 'br_comet' ? o.plus : one);   // a troop of four, its fourth a Firefly once there were any
    return out;
  }
  // WHOSE MEN CARRY THE GUN. A template's bearers are the line infantry's; in a Marine, a parachute or an SS company
  // the crews of its machine guns and mortars are Marines, parachutists and SS like the rest, in their own kit.
  var KIT = [
    [/^us_marine/, { usrifle: 'usmarine', ussmg: 'usmarine', usscout: 'usmarine' }], [/^us_para/, { usrifle: 'uspara', usscout: 'uspara' }],
    [/^uk_(para|airl)/, { ukrifle: 'ukpara' }], [/^uk_can/, { ukrifle: 'ukcanadian' }], [/^uk_pol/, { ukrifle: 'ukpolish' }], [/^uk_cdo/, { ukrifle: 'ukcommando' }],
    [/^ger_ss/, { gergren: 'gerss' }], [/^ger_fj/, { gergren: 'gerfj' }], [/^ger_geb/, { gergren: 'gergebirg' }], [/^ger_(vg|vsturm)/, { gergren: 'gervolks' }],
    [/^fr_legion/, { frrifle: 'frlegion' }], [/^fr_tir/, { frrifle: 'frtirailleur' }], [/^it_bers/, { itfante: 'itbersag' }], [/^jp_snlf/, { jprifle: 'jpsnlf' }],
  ];
  function kitOf(id) { for (var i = 0; i < KIT.length; i++) if (KIT[i][0].test(id)) return KIT[i][1]; return null; }
  // who is kept longest when a squad is under strength: its leader, its weapon, its aid man
  var KEEP = /officer|usbar|ukbren|sovdp28|frfm2429|itbreda|jptype9|mg42|mg34|30cal|fiftycal|vickers|maxim|hotch|jpknee|mortar|60mm|bazooka|piat|schreck|panzerfaust|ptrd|flame|sniper|medic|sani|ramc|sanin|eisei|portaf|brancard/;
  /** A squad cut to a share of its strength: riflemen go first, the leader and
   *  the machine gun last, and nobody is left as a pair out of a dozen. */
  function cutMen(men, k) {
    if (k >= 0.999 || men.length < 3) return men.slice();
    var n = Math.max(3, Math.round(men.length * k));
    var idx = men.map(function (m, i) { return { i: i, w: i === 0 ? 0 : KEEP.test(m) ? 1 : 2 }; }), keep = {};
    idx.sort(function (a, b) { return a.w - b.w || a.i - b.i; });
    idx.slice(0, n).forEach(function (x) { keep[x.i] = true; });
    return men.filter(function (m, i) { return keep[i]; });
  }
  function clampN(v, a, b) { v = Math.round(+v || 0); return v < a ? a : v > b ? b : v; }
  function vehicular(tid, men) {
    var t = TPL()[tid];
    return !!t && (t.cat === 'armour' || t.cat === 'transport' || (t.cat === 'recon' && t.men.length <= 2 && t.men.every(function (m) { return m === t.men[0]; })));
  }

  /** A fresh choice of a formation. The shape the setup keeps and remembers:
   *  { id, tank: which of its tanks, str: 0.3…1, q: quality 0 | 1 | 2 | null
   *    (as raised), off: { part: 1 }, lost: { 'part:n': 1 }, vet: { 'part:n':
   *    0 | 2 }, att: { attachment: n }, ride: do the vehicles come, name } */
  function choice(id, o) {
    o = o || {};
    return { id: id, n: o.n | 0, tank: o.tank | 0, str: o.str || 1, q: o.q == null ? null : o.q, off: o.off || {}, lost: o.lost || {}, vet: o.vet || {}, att: o.att || {}, ride: o.ride !== false, name: o.name || '', wave: o.wave || null };
  }
  /** …made safe: what a remembered or hand-written choice may ask for. A map's
   *  `hist122.forces` side may say `formation` for `id` and `attach` for `att`. */
  function clean(c, when, all) {
    var f = c && FORMATIONS[c.id || c.formation];
    if (!f) return null;
    var out = choice(f.id, {}), k, att = c.att || c.attach || {};
    if (typeof c.tank === 'string') tanksOf(f, when && when.date, when && when.front, all).forEach(function (k, i) { if (k.t === c.tank) out.tank = i; });
    else out.tank = clampN(c.tank, 0, Math.max(0, (f.tanks || [0]).length - 1));
    out.str = Math.max(0.3, Math.min(1, +c.str || 1));
    out.n = c.size === 'platoon' ? 1 : c.size === 'company' ? 0 : clampN(c.n, 0, 9);
    if (out.n >= lineOf(f).length) out.n = 0;
    out.q = c.q === 0 || c.q === 1 || c.q === 2 ? c.q : null;
    if (c.wave && c.wave.n > 0) {                       // the platoons that come second (`wave`), as long as there are more than that
      out.wave = { n: clampN(c.wave.n, 1, 9), att: {} };
      for (k in (c.wave.att || {})) if (ATTACH[k] && +c.wave.att[k] > 0) out.wave.att[k] = +c.wave.att[k];
    }
    out.ride = c.ride !== false;
    out.name = String(c.name || '').slice(0, 60);
    for (k in (c.off || {})) if (c.off[k] && f.parts[+k]) out.off[+k] = 1;
    for (k in (c.lost || {})) if (c.lost[k]) out.lost[k] = 1;
    for (k in (c.vet || {})) if (c.vet[k] === 0 || c.vet[k] === 2) out.vet[k] = c.vet[k];
    for (k in att) {
      var a = ATTACH[k], n;
      if (!a || a.nat !== f.nat || (!all && !attachOk(a, when && when.date, when && when.front))) continue;
      var size = vehiclesOf(a), raw = att[k];
      n = size ? clampN(tanksIn(raw, size), 0, a.max * size) / size : clampN(raw, 0, a.max);
      if (n) out.att[k] = n;
    }
    return out;
  }
  var ARM_OF_CAT = { weapons: 'weapons', at: 'at', engineers: 'engineers', armour: 'armour', infantry: 'infantry', recon: 'recon', guns: 'artillery', other: 'hq' };
  /** THE FORCE: groups in the order they are commanded, each
   *  { key, name, arm, paper, off, att, squads: [{ key, t, men, full, name, vet, veh, ride, lost, on }] }.
   *  Squads the choice has lost, or parts it leaves out, are listed with
   *  `on: false`, so the picker can show and restore them. */
  function build(c, when, all) {
    var f = c && FORMATIONS[c.id], T = TPL(), out = [];
    if (!f) return out;
    var date = when && when.date, front = when && when.front, P0 = PART[f.nat] || PART.us;
    var tanks = f.tanks ? tanksOf(f, date, front, all) : [], tank = tanks.length ? tanks[Math.min(c.tank | 0, tanks.length - 1)] : null;
    if (f.tanks && !tank) tank = { t: f.tanks[0][1], u: f.tanks[0][2] };
    var kit = kitOf(f.id) || (f.nat === 'ger' && /\bSS-/.test(c.name || '') ? kitOf('ger_ss') : null);      // the grenadiers with an SS tank company are SS
    var squadsOfEls = function (els, key) {
      var list = [], n = 0, rifles = 0;
      els.forEach(function (e) {
        var o = e[2] || {}, t = tmplOf(e, tank, date, front);
        if (!t || !T[t]) return;
        if (!all && o.from && date && date < o.from) return;
        // a weapon not issued yet is left off the field; the company's riflemen never are
        if (!all && !o.old && e[0].charAt(0) !== '@' && T[t].cat !== 'rifle' && T[t].cat !== 'command' && !existed(t, date, front)) return;
        for (var i = 0; i < e[1]; i++) {
          var men = menOf(e, tank, date, front), nm;
          if (!men.length) continue;
          if (kit) men = men.map(function (m) { return kit[m] || m; });
          if (T[t].cat === 'rifle' && !o.name) nm = P0.squad(++rifles);
          else nm = (o.name || nameOf(t, date)) + (o.num ? ' ' + (i + o.num) : e[1] > 1 ? ' ' + (i + 1) : '');
          list.push({ key: key + ':' + (n++), t: t, men: men, full: men.length, name: nm, vet: T[t].vet == null ? 1 : T[t].vet, ride: !!o.ride, veh: vehicular(t, men) });
        }
      });
      return list;
    };
    var line = c.n ? lineOf(f) : null;
    f.parts.forEach(function (p, pi) {
      var at = line ? line.indexOf(pi) : 0, els = p.els, name = p.name;
      if (line && (at >= c.n || (at < 0 && c.n < 2 && (p.arm === 'hq' || pi === 0)))) return;            // not here: another platoon, or the company's headquarters
      if (line && at < 0 && p.arm !== 'hq' && pi !== 0) els = p.els.map(function (e) { return [e[0], Math.ceil(e[1] * c.n / line.length), e[2]]; });   // their share of its weapons
      var sq = squadsOfEls(els, String(pi));
      if (els !== p.els && sq.length) name = sq.length === 1 ? sq[0].name : p.arm === 'weapons' ? partName(f.nat, 'weapons', 2) : name;
      if (sq.length) out.push({ key: String(pi), name: name, arm: p.arm, paper: p.paper, off: !!c.off[pi], att: null, squads: sq });
      else if (p.paper) out.push({ key: String(pi), name: p.name, arm: p.arm, paper: p.paper, off: true, att: null, squads: [] });
    });
    if (c.wave) { var L0 = lineOf(f); out.forEach(function (g) { if (L0.indexOf(+g.key) >= c.wave.n) g.wave = true; }); }      // the platoons of the second wave
    if (line) {                                    // a platoon on its own comes first, then what the company gave it
      var rank = function (g) { return g.arm === 'hq' || +g.key === 0 && f.kind === 'armour' ? 0 : line.indexOf(+g.key) >= 0 ? 1 : 2; };
      out = out.map(function (g, i) { return { g: g, i: i }; }).sort(function (a, b) { return rank(a.g) - rank(b.g) || a.i - b.i; }).map(function (x) { return x.g; });
    }
    // what is lent: two sections of the same guns are one platoon of them, two tank platoons are two
    ORDER_A.forEach(function (id) {
      var n = +c.att[id] || 0, a = ATTACH[id], apart, g = null, nm, i;
      if (!n || !a) return;
      apart = a.cat === 'armour' || a.cat === 'infantry';
      nm = a.g || [a.name];
      var size = vehiclesOf(a), want = Math.round(n * size);          // tanks, where it is tanks that are lent
      if (size) n = Math.ceil(want / size);
      for (i = 0; i < n; i++) {
        var sq = squadsOfEls(a.els, 'a.' + id + '.' + i), have = size ? Math.min(size, want - i * size) : 0, whole = nm[0];
        if (have < size) {                                              // half a platoon, or the two that were left
          var over = size - have, one = sq[0] && nameOf(sq[0].t, date).replace(/ \(.*$/, '');
          for (var j = sq.length - 1; j >= 0 && over > 0; j--) while (over > 0 && sq[j].men.length) { sq[j].men.pop(); over--; }
          sq = sq.filter(function (s) { s.full = s.men.length; return s.full > 0; });
          whole = have === 1 ? one || nm[0] : have === halfOf(size) ? halfName(nm[0]) : nm[0] + ' (' + have + ')';
          if (sq.length === 1) sq[0].name = whole;
        }
        if (!sq.length) continue;
        if (!g || apart) {
          g = { key: 'a.' + id + (apart ? '.' + i : ''), name: whole + (apart && n > 1 && whole === nm[0] ? ' ' + (i + 1) : ''), arm: ARM_OF_CAT[a.cat], paper: 0, off: false, att: id, squads: [] };
          if (c.wave && apart && i >= Math.ceil(c.wave.att[id] || 0)) g.wave = true;
          out.push(g);
        } else { g.name = nm[nm.length - 1]; }
        sq.forEach(function (s) { g.squads.push(s); });
      }
      if (g && !apart && n > 1) {                  // numbered through the platoon: Vickers 1 to 4
        var by = {};
        g.squads.forEach(function (s) { var base = s.name.replace(/ \d+$/, ''); by[base] = (by[base] || 0) + 1; s.name = base + ' ' + by[base]; });
      }
    });
    // the company's own machine guns and the battalion's are two groups: the lent one says whose it is
    var whose = { battalion: { us: 'Bn', uk: 'Bn', ger: 'Btl.', sov: 'Btn', fr: 'Btn', it: 'Btg', jp: 'Dai' }[f.nat], division: 'Div', regiment: { us: 'Regt', uk: 'Regt', ger: 'Rgt.' }[f.nat] || 'Regt' }, names = {};
    out.forEach(function (g) {
      if (g.att && names[g.name] && whose[ATTACH[g.att].lvl]) g.name += ' (' + whose[ATTACH[g.att].lvl] + ')';
      names[g.name] = true;
    });
    // strength, quality, what is lost
    var fleet = [], total = 0;
    out.forEach(function (g) {
      var veh = 0;
      g.squads.forEach(function (s) {
        s.lost = !!c.lost[s.key];
        s.on = !g.off && !s.lost && !(s.ride && c.ride === false);
        if (c.vet[s.key] != null) s.vet = c.vet[s.key]; else if (c.q != null && !g.att) s.vet = c.q;
        if (g.att || !s.on) return;                // what is lent arrives as it was asked for
        if (s.veh) veh += s.full; else s.men = cutMen(s.men, c.str);
      });
      if (veh) { fleet.push({ g: g, n: veh, keep: Math.floor(veh * c.str + 1e-9), over: veh * c.str % 1 }); total += veh; }
    });
    // the company's tanks as a whole at that strength: six left of fourteen are one at headquarters and five in the platoons
    if (total && c.str < 0.999) {
      var left = Math.max(1, Math.round(total * c.str)) - fleet.reduce(function (a, x) { return a + x.keep; }, 0);
      fleet.slice().sort(function (a, b) { return b.over - a.over; }).forEach(function (x) { if (left > 0 && x.keep < x.n) { x.keep++; left--; } });
      fleet.forEach(function (x) {
        var cut = x.n - x.keep;
        for (var i = x.g.squads.length - 1; i >= 0; i--) {
          var s = x.g.squads[i];
          while (s.on && s.veh && cut > 0 && s.men.length) { s.men.pop(); cut--; }
          if (!s.men.length) s.on = false;
        }
      });
    }
    return out;
  }
  /** Squads, men, guns and vehicles of a built force. `full` is what it would
   *  field at strength, `paper` what the table gives the whole company. */
  function tally(groups, defOf) {
    var o = { squads: 0, men: 0, guns: 0, vehicles: 0, full: 0, own: 0, ownV: 0, fullV: 0, platoons: 0 };
    groups.forEach(function (g) {
      if (g.squads.some(function (s) { return s.on; })) o.platoons++;
      g.squads.forEach(function (s) {
        if (!g.att) { if (s.veh) o.fullV += s.full; else o.full += s.full; }
        if (!s.on) return;
        o.squads++;
        s.men.forEach(function (m) {
          var d = defOf && defOf(m);
          if (s.veh || (d && d.vehicle)) { o.vehicles++; if (!g.att) o.ownV++; }
          else if (d && (d.kind === 'atgun' || d.kind === 'artillery')) o.guns++;
          else { o.men++; if (!g.att) o.own++; }
        });
      });
    });
    return o;
  }
  /** "Rifle Company B", "2. Grenadier-Kompanie". */
  function companyName(f, c) {
    if (c && c.name) return c.name;
    if (!f) return '';
    if (!f.letter) return f.name;
    return f.nat === 'us' || f.nat === 'uk' ? f.name.replace(/ \(.*\)$/, '') + ' ' + f.letter : f.letter + ' ' + f.name;
  }

  // ===========================================================================
  // THE GROUND — where a company stands on its start line or in its zone
  // ===========================================================================
  /** Spots for a built force, in cells: [{ g, s, x, z }] in group order.
   *  `lines` are start points across the front ({cx, cz}), `fwd` the way the
   *  side faces. Each rifle platoon takes a line, left to right, its squads
   *  abreast with its headquarters behind them; the company headquarters and
   *  the support weapons go behind the centre, armour on the flanks and
   *  between, guns and vehicles last. */
  var LANE = 11, ROW = 9, BACK2 = 20, FRONT = 46, SUPP = 26, LONG = 100;
  /** WHERE TWO COMPANIES STAND TOWARDS EACH OTHER in a standard battle. The map gave each side three to six start lines on a front of a mile, and a company takes
   *  one of them. Each side choosing for itself, both near the middle of their own, they stood 1,450 metres apart at Cobra Breach (the map's own men: 880) and 38 at
   *  Pegasus Bridge (270). So it is ONE choice: the pair of lines nearest both middles (the defender's counts double: he stands on what he defends, the attacker comes
   *  to him) that stands `o.goal` cells apart, as far as the map's own men did. Where a pair is
   *  too far, the attacker (`o.attacker`; both sides where nobody attacks) starts further forward, as far as `o.way` lets him; where rocks or a river stop him short, the
   *  next pair is tried.
   *  Returns { 1: { cx, cz, fwd, moved }, 2: ..., d }: the middle of each front, the way it faces (towards the other), and how far it was brought forward. */
  function face(l1, l2, o) {
    var goal = o.goal > 0 ? o.goal : LONG, way = o.way || function () { return true; }, G = o.G, hyp = function (x, z) { return Math.sqrt(x * x + z * z); }, best = null, off = Infinity, pairs = [];
    var middle = function (l) { var w = 0, x = 0, z = 0; l.forEach(function (q) { var k = q.w || 1; w += k; x += q.cx * k; z += q.cz * k; }); return { x: x / w, z: z / w }; }, m1 = middle(l1), m2 = middle(l2);
    l1.forEach(function (a) { l2.forEach(function (b) {
      var d = hyp(a.cx - b.cx, a.cz - b.cz), c = hyp(a.cx - m1.x, a.cz - m1.z) * (o.attacker === 2 ? 2 : 1) + hyp(b.cx - m2.x, b.cz - m2.z) * (o.attacker === 1 ? 2 : 1) + Math.max(0, d - goal * 1.1) + Math.max(0, goal * 0.9 - d) * 3;
      pairs.push({ a: a, b: b, d: d, c: c, k: pairs.length });
    }); });
    pairs.sort(function (p, q) { return p.c - q.c || p.k - q.k; });
    for (var n = 0; n < pairs.length && n < 12 && off > goal * 0.15 + 8; n++) {
      var p = pairs[n], at = { 1: { cx: p.a.cx, cz: p.a.cz, moved: 0 }, 2: { cx: p.b.cx, cz: p.b.cz, moved: 0 } }, gap = function () { return hyp(at[1].cx - at[2].cx, at[1].cz - at[2].cz); };
      if (p.d > goal * 1.15 + 8) (o.attacker === 1 || o.attacker === 2 ? [o.attacker] : [1, 2]).forEach(function (T, i, who) {
        var me = at[T], him = at[T === 1 ? 2 : 1], D = gap(), ux = (him.cx - me.cx) / D, uz = (him.cz - me.cz) / D, from = { cx: me.cx, cz: me.cz };
        for (var s = (p.d - goal) / who.length; s >= 8; s -= 8) {
          var to = { cx: clampN(Math.round(from.cx + ux * s), 7, G - 8), cz: clampN(Math.round(from.cz + uz * s), 7, G - 8) };
          if (way(from, to)) { me.cx = to.cx; me.cz = to.cz; me.moved = s; break; }
        }
      });
      var e = Math.abs(gap() - goal);
      if (e < off - 1e-6) { off = e; best = at; best.d = gap(); }
    }
    if (!best || best.d < 1) return null;
    var d = best.d;
    best[1].fwd = { x: (best[2].cx - best[1].cx) / d, z: (best[2].cz - best[1].cz) / d };
    best[2].fwd = { x: -best[1].fwd.x, z: -best[1].fwd.z };
    return best;
  }
  function lay(groups, lines, fwd, G, foe) {
    var px = -fwd.z, pz = fwd.x, zs = lines.map(function (z) { return { cx: z.cx, cz: z.cz, w: z.w || 1 }; });
    zs.sort(function (a, b) { return (a.cx * px + a.cz * pz) - (b.cx * px + b.cz * pz); });
    var nz = zs.length, mid = (nz - 1) >> 1, deep, out = [];
    var put = function (zi, g, s, lat, back) { out.push({ g: g, s: s, zi: zi, lat: lat, back: back }); };
    var live = groups.map(function (g) { return { g: g, sq: g.squads.filter(function (s) { return s.on; }) }; }).filter(function (x) { return x.sq.length; });
    var of = function (arms) { return live.filter(function (x) { return arms.indexOf(x.g.arm) >= 0 && !x.g.wave; }); }, second = live.filter(function (x) { return x.g.wave; });
    var foot = of(['infantry', 'engineers']), tanks = of(['armour']), front = foot.length ? foot : tanks;
    // the platoons in line, one to a start line; more than there are lines form a second wave behind
    var nl = Math.min(nz, front.length), pick = [], i;
    for (i = 0; i < nl; i++) pick.push(nl === 1 ? mid : Math.round(i * (nz - 1) / (nl - 1)));
    // WHAT FIGHTS TOGETHER STANDS TOGETHER. The stock maps put a platoon's worth of men on five start lines a mile across, and
    // a platoon dealt over them had its machine guns half a mile from its riflemen. The force stands on the start line in the
    // middle of the map's own men, its platoons at most FRONT cells apart, its supports within SUPP cells to either side.
    if (nz > 1 || foe && foe.line) {
      var lat = zs.map(function (z) { return z.cx * px + z.cz * pz; }), dep = zs.map(function (z) { return z.cx * fwd.x + z.cz * fwd.z; }), sw = 0, sl = 0, sd = 0, bd = Infinity;
      zs.forEach(function (z, k) { sw += z.w; sl += z.w * lat[k]; sd += z.w * dep[k]; });
      zs.forEach(function (z, k) { var a = lat[k] - sl / sw, b = dep[k] - sd / sw, q = a * a + b * b; if (q < bd) { bd = q; mid = k; } });
      // HOW FAR OFF THE ENEMY IS belongs to the map as well. The line nearest the middle left a kilometre between the sides on Ponyri (the map's own men: 530 m) and a
      // quarter of an hour before the first shot; 1.7 km at Salerno (1.0 km). So a line pays for every cell it stands further from the enemy (`foe.at`, his men, in
      // cells) than the map's own men did (`foe.gap`), half as much again as for a cell away from the middle.
      if (foe && foe.at && foe.at.length) {
        var g0 = foe.gap > 0 ? foe.gap : LONG, price = function (k) {
          var a = lat[k] - sl / sw, b = dep[k] - sd / sw, near = Infinity;
          foe.at.forEach(function (p) { var u = zs[k].cx - p.cx, v = zs[k].cz - p.cz; near = Math.min(near, u * u + v * v); });
          return Math.sqrt(a * a + b * b) + Math.max(0, Math.sqrt(near) - g0) * 1.5;
        }, best = price(mid);
        zs.forEach(function (z, k) { var c = price(k); if (c < best - 4) { best = c; mid = k; } });
      }
      var M = zs[mid], lo = lat[0], hi = lat[nz - 1], here = lat[mid], want = null, line = foe && foe.line;
      if (line) {      // the middle of the front was chosen for both sides together (`face`): the front is laid out from it, whatever the map's other lines are
        var span = nl > 1 ? FRONT * (nl - 1) / 2 : SUPP;
        M = line; here = M.cx * px + M.cz * pz; lo = Math.min(lo, here - span); hi = Math.max(hi, here + span);
      }
      var gap = nl > 1 ? (hi - lo) / (nl - 1) : 0;
      if (nl === 1) want = [Math.max(lo, here - SUPP), here, Math.min(hi, here + SUPP)].filter(function (v, k) { return k === 1 || Math.abs(v - here) >= LANE; });
      else if (gap > FRONT || nl < nz || line) {
        gap = Math.min(FRONT, gap);
        var half = gap * (nl - 1) / 2, c = Math.max(lo + half, Math.min(hi - half, here));
        for (want = [], i = 0; i < nl; i++) want.push(c - half + i * gap);
      }
      if (want) {
        zs = want.map(function (v) {
          var at = function (d) { return { cx: clampN(M.cx + px * d, 7, G - 8), cz: clampN(M.cz + pz * d, 7, G - 8), w: 1 }; }, d = v - here, z = at(d);
          if (line && foe.way) while (Math.abs(d) > LANE && !foe.way(M, z)) { d -= d > 0 ? 6 : -6; z = at(d); }      // a wing across a river stands closer in
          return z;
        });
        nz = zs.length;
        pick = nl === 1 ? [want.indexOf(here)] : want.map(function (v, k) { return k; });
        mid = nl === 1 ? pick[0] : (nz - 1) >> 1;
      }
    }
    deep = zs.map(function () { return 0; });
    front.forEach(function (x, i) {
      var zi = pick[i % nl], base = deep[zi], wide = x.g.arm === 'armour' ? 13 : LANE;
      var cars = x.sq.filter(function (s) { return s.veh && x.g.arm !== 'armour'; });
      var men = x.sq.filter(function (s) { return cars.indexOf(s) < 0; });
      var hq = men.filter(function (s) { return TPL()[s.t].cat === 'command'; }), line = men.filter(function (s) { return hq.indexOf(s) < 0; });
      line.forEach(function (s, k) {
        var row = Math.floor(k / 3), inRow = Math.min(3, line.length - row * 3);
        put(zi, x.g, s, (k % 3 - (inRow - 1) / 2) * wide, base + row * ROW);
      });
      var b = base + Math.ceil(line.length / 3) * ROW;
      hq.forEach(function (s, k) { put(zi, x.g, s, k * 6, b - 3); });
      if (hq.length) b += 3;
      cars.forEach(function (s, k) { put(zi, x.g, s, k * 12, b + 6); });
      deep[zi] = b + (cars.length ? 14 : 0) + 4;
    });
    var behind = function (list, wide, row) {
      list.forEach(function (x, i) {
        var zi = x.g.arm === 'hq' ? mid : [mid, nz - 1, 0][i % 3];
        x.sq.forEach(function (s, k) { put(zi, x.g, s, (k % 3 - (Math.min(3, x.sq.length - Math.floor(k / 3) * 3) - 1) / 2) * wide, deep[zi] + Math.floor(k / 3) * row); });
        deep[zi] += Math.ceil(x.sq.length / 3) * row + 2;
      });
    };
    behind(of(['hq']), 8, 7);
    behind(of(['weapons']), 9, 7);
    behind(of(['at']), 13, 8);
    if (foot.length) tanks.forEach(function (x, i) {
      var zi = [0, nz - 1, mid][i % 3], side = nz === 1 ? (i % 2 ? 1 : -1) : zi === 0 ? -1 : zi === nz - 1 ? 1 : 0;
      x.sq.forEach(function (s, k) { put(zi, x.g, s, side * LANE * 1.6 + (k - (x.sq.length - 1) / 2) * 13, Math.max(12, deep[zi] - 6)); });
      deep[zi] += side ? 6 : 14;
    });
    behind(of(['recon']), 12, 8);
    behind(of(['artillery']), 14, 9);
    behind(of(['transport']), 14, 9);
    // the second wave in its assembly area, a hundred metres and more behind the first (`Game._deployEchelon`'s ECHELON_BACK)
    second.forEach(function (x, i) {
      var zi = second.length === 1 ? mid : Math.round(i % nz), base = Math.max(BACK2, deep[zi] + 4), wide = x.g.arm === 'armour' ? 13 : LANE;
      x.sq.forEach(function (s, k) { put(zi, x.g, s, (k % 3 - (Math.min(3, x.sq.length - Math.floor(k / 3) * 3) - 1) / 2) * wide, base + Math.floor(k / 3) * ROW); });
      deep[zi] = base + Math.ceil(x.sq.length / 3) * ROW;
    });
    // room behind each line to the map's edge: a deep column closes up rather than leave the map
    zs.forEach(function (z, zi) {
      var need = 0, room = Infinity;
      out.forEach(function (p) { if (p.zi === zi) need = Math.max(need, p.back); });
      if (fwd.x > 1e-6) room = Math.min(room, (z.cx - 4) / fwd.x); else if (fwd.x < -1e-6) room = Math.min(room, (G - 5 - z.cx) / -fwd.x);
      if (fwd.z > 1e-6) room = Math.min(room, (z.cz - 4) / fwd.z); else if (fwd.z < -1e-6) room = Math.min(room, (G - 5 - z.cz) / -fwd.z);
      var k = need > room ? Math.max(0.35, room / need) : 1;
      out.forEach(function (p) {
        if (p.zi !== zi) return;
        p.x = clampN(z.cx + px * p.lat - fwd.x * p.back * k, 7, G - 8);
        p.z = clampN(z.cz + pz * p.lat - fwd.z * p.back * k, 7, G - 8);
      });
    });
    return out;
  }

  // ===========================================================================
  // THE SIDE AS IT IS COMMANDED
  // ===========================================================================
  /** What a squad is, from its living men first and its template second:
   *  a pair with a bazooka is a bazooka team whatever it was bought as. */
  function kindOf(sq) {
    var live = (sq.members || []).filter(function (u) { return u.alive; }), n = live.length, c = {}, g = sq.group;
    live.forEach(function (u) {
      var d = u.def || {}, k = d.vehicle ? (d.kind === 'tank' || d.kind === 'flametank' ? 'armour' : d.kind === 'artillery' ? 'artillery' : 'transport')
        : d.kind === 'atgun' ? 'at' : d.kind === 'artillery' ? 'artillery' : d.kind === 'hmg' ? 'mg' : d.kind === 'mortar' ? 'mortar' : d.kind === 'sniper' ? 'sniper'
          : d.kind === 'rocket' || d.kind === 'suicide' || /ptrd|lunge/.test(u.type) ? 'atteam' : d.kind === 'officer' ? 'officer' : d.kind === 'engineer' ? 'engineer' : 'foot';
      c[k] = (c[k] || 0) + 1;
    });
    if (g === 'command') return 'hq';
    if (g === 'recon') return c.sniper && n <= 3 ? 'sniper' : 'recon';
    if (c.armour) return g === 'recon' ? 'recon' : 'armour';
    if (c.at) return 'at';
    if (c.artillery) return 'artillery';
    if (c.transport) return 'transport';
    if (n <= 7 || g === 'mg' || g === 'mortar' || g === 'at' || g === 'weapons') {
      if (c.mortar) return 'mortar';
      if (c.sniper && n <= 3) return 'sniper';
      if (c.atteam && n <= 4) return 'atteam';
      if (c.mg && n <= 7 && g !== 'rifle') return 'mg';
      if (c.officer && n <= 6 && g !== 'rifle') return 'hq';
    }
    if ((c.engineer || 0) >= 2 && c.engineer * 4 >= n) return 'engineers';
    return 'infantry';
  }
  var ARM_OF_KIND = { infantry: 'infantry', engineers: 'engineers', hq: 'hq', mg: 'weapons', mortar: 'weapons', weapons: 'weapons', atteam: 'at', at: 'at', armour: 'armour', sniper: 'recon', recon: 'recon', artillery: 'artillery', transport: 'transport' };
  function armOf(sq) { return sq.arm122 || ARM_OF_KIND[kindOf(sq)] || 'infantry'; }

  function liveOf(sq) { var m = sq.members || [], n = 0; for (var i = 0; i < m.length; i++) if (m[i].alive) n++; return n; }
  function teamOf(sq) { var m = sq.members || []; for (var i = 0; i < m.length; i++) if (m[i].alive) return m[i].team; return 0; }
  function centre(sq) {
    var m = sq.members || [], x = 0, z = 0, n = 0;
    for (var i = 0; i < m.length; i++) if (m[i].alive) { x += m[i].pos.x; z += m[i].pos.z; n++; }
    return n ? { x: x / n, z: z / n } : { x: 0, z: 0 };
  }
  function squadsOf(game, T) { return (game.squads || []).filter(function (sq) { return liveOf(sq) && teamOf(sq) === T; }); }

  // how many squads make a platoon of each kind, and the order they are listed in
  var PER = { infantry: 3, engineers: 3, weapons: 6, atteam: 9, at: 4, armour: 4, sniper: 9, recon: 6, artillery: 6, transport: 9, hq: 9 };
  // WHAT A SQUAD IS CALLED: its own army's word, whoever laid it. The squads of the free list and of the campaign were named
  // half in English ("Rifle Gruppe", "Maxim Team"); here they are what the men would have said. Vehicles and guns keep the
  // name of the thing.
  var SQUAD_NAME = {
    ger_hq: 'Kompanietrupp', ger_gruppe: 'Schützengruppe', ger_reserve: 'Reserve-Gruppe', ger_volks: 'Volksgrenadier-Gruppe', ger_ss: 'SS-Panzergrenadier-Gruppe', ger_fj: 'Fallschirmjäger-Gruppe', ger_pioneer: 'Pioniergruppe',
    ger_mg: 's.M.G.-Trupp', ger_mortar: 'Granatwerfertrupp', ger_faust: 'Panzerfaust-Trupp', ger_aufklarer: 'Spähtrupp', ger_flame: 'Flammenwerfer-Trupp', ger_fjmg: 's.M.G.-Trupp', ger_ost: 'Ost-Gruppe', ger_schreck: 'Panzerschreck-Trupp',
    ger_goliath: 'Goliath-Trupp', ger_gebirg: 'Gebirgsjäger-Gruppe', ger_stg: 'Sturmgruppe', ger_zugtrupp_fw: 'Zugtrupp', ger_gruppe40: 'Schützengruppe', ger_gruppe42: 'Schützengruppe', ger_gruppe44: 'Grenadier-Gruppe', ger_smg34: 's.M.G.-Trupp',
    ger_vg_sturm: 'Sturmgruppe', ger_vg_mg: 'MG-Gruppe', ger_vg_zug: 'Zugtrupp', ger_pzgren: 'Panzergrenadier-Gruppe', ger_pzgrenmot: 'Panzergrenadier-Gruppe', ger_ss_zug: 'Zugtrupp', ger_fj_zug: 'Zugtrupp', ger_fj40: 'Fallschirmjäger-Gruppe', ger_pion42: 'Pioniergruppe',
    sov_hq: 'Komroty', sov_rota42: 'Komroty', sov_plhq: 'Komvzvod', sov_plhq41: 'Komvzvod', sov_rifle: 'Strelkovoye Otd.', sov_otd41: 'Strelkovoye Otd.', sov_otdh: 'Strelkovoye Otd.', sov_guards: 'Gvardeyskoye Otd.', sov_storm: 'Shturmovoye Otd.', sov_penal: 'Shtrafniki',
    sov_maxim: 'Pulemyotny Raschyot', sov_ptrd: 'Raschyot PTR', sov_mortar: 'Minomyotny Raschyot', sov_sniper: 'Snayperskaya Para', sov_aid: 'Sanitarnoye Otd.', sov_t34: 'T-34-85', sov_katyusha: 'Batareya BM-13',
    jp_aid: 'Eiseihei', jp_type92: 'Kikanjū Buntai', jp_knee: 'Tekidantō Buntai', jp_lunge: 'Nikuhaku-han', jp_type1at: 'Sokushahō',
    it_breda37: 'Squadra Breda 37', it_bers_mitr: 'Gruppo mitragliatori', fr_hq: 'Chef de section', fr_aid: 'Brancardiers', fr_groupe40: 'Groupe de combat', fr_groupe44: 'Groupe de combat', fr_bazooka2: 'Équipe bazooka', fr_alpin: 'Groupe de chasseurs alpins',
    fr_legion: 'Groupe de Légion', fr_tirailleur: 'Groupe de tirailleurs', br_hq40: 'Company HQ', br_section40: 'Rifle Section', us_rifle42: 'Rifle Squad', us_rifle44: 'Rifle Squad',
  };
  /** The army's own word for a squad. From October 1942 the German infantry were Grenadiers. */
  function nameOf(t, date) {
    if (t === 'ger_gruppe' && (!date || date >= 19421015)) return 'Grenadier-Gruppe';
    return SQUAD_NAME[t] || (TPL()[t] ? TPL()[t].name : t);
  }
  var KIND_ORDER = ['hq', 'infantry', 'engineers', 'weapons', 'atteam', 'at', 'armour', 'sniper', 'recon', 'artillery', 'transport'];

  /** Give every squad of side T a platoon, a name and a company. What a squad
   *  already carries is kept: the campaign's platoons, the setup's formation.
   *  Riflemen are cut into platoons of three squads; everything else is one
   *  group of its kind, called what it is — a patrol, a bazooka team. */
  function organise(game, T) {
    var all = squadsOf(game, T), i;
    if (!all.length) return 0;
    var todo = all.filter(function (sq) { return sq.platoon === null || sq.platoon === undefined || !sq.platoonName; });
    var nation = nationOfSquads(all), next = 0, seq = 0, made = 0;
    all.forEach(function (sq) { if (todo.indexOf(sq) < 0 && sq.platoon + 1 > next) next = sq.platoon + 1; });
    // across the front, left to right: the side's own line, so the 1st Platoon is on the left
    var own = { x: 0, z: 0 }, foe = { x: 0, z: 0 }, no = 0, nf = 0;
    (game.units || []).forEach(function (u) {
      if (!u.alive) return;
      if (u.team === T) { own.x += u.pos.x; own.z += u.pos.z; no++; } else if (u.team > 0) { foe.x += u.pos.x; foe.z += u.pos.z; nf++; }
    });
    var dx = nf && no ? foe.x / nf - own.x / no : 0, dz = nf && no ? foe.z / nf - own.z / no : (T === 2 ? 1 : -1);
    var side = function (p) { return p.x * -dz + p.z * dx; }, by = {};
    todo.forEach(function (sq) { var k = kindOf(sq), b = k === 'mg' || k === 'mortar' ? 'weapons' : k; (by[b] || (by[b] = [])).push({ sq: sq, k: k, c: centre(sq), i: seq++ }); });
    KIND_ORDER.forEach(function (kind) {
      var list = by[kind];
      if (!list) return;
      list.sort(function (p, q) { return side(p.c) - side(q.c) || p.i - q.i; });
      var k = Math.max(1, Math.round(list.length / (PER[kind] || 6))), nth = 0;
      for (i = 0; i < k; i++) {
        var part = list.slice(Math.floor(i * list.length / k), Math.floor((i + 1) * list.length / k));
        if (!part.length) continue;
        nth++;
        var nat = nationOfSquads(part.map(function (p) { return p.sq; }));
        // the stock maps give every Allied side American mortars and every Axis one German trucks: a crew speaks its side's language
        if (kind !== 'infantry' && nat !== nation && (nat === 'us' || nat === 'ger')) nat = nation;
        var P0 = PART[nat] || PART.us, what = kind, n = part.length, name;
        if (kind === 'armour' || kind === 'at' || kind === 'artillery' || kind === 'transport' || kind === 'recon') n = kind === 'recon' ? part.length : part.reduce(function (a, p) { return a + liveOf(p.sq); }, 0);
        if (kind === 'weapons' && part.every(function (p) { return p.k === part[0].k; })) what = part[0].k;   // all machine guns, or all mortars
        name = kind === 'infantry' ? (list.length === 1 ? P0.lone : P0.infantry(nth)) : partName(nat, what, n) + (k > 1 ? ' ' + nth : '');
        part.forEach(function (p, j) {
          p.sq.platoon = next; p.sq.platoonName = name; p.sq.arm122 = ARM_OF_KIND[kind]; made++;
          // the squad layer calls a stock map's sections "1. Zug", "2nd Platoon", "Able Tanks": here they are the squads of
          // a platoon, in the words of their own army
          if (p.sq.tmpl || p.sq.campaignUid) return;
          if (kind === 'infantry') { p.sq.name = list.length > 1 ? P0.squad(j + 1) : P0.lone; return; }
          var same = part.filter(function (q) { return q.k === p.k; });
          p.sq.name = same.length > 1 ? partName(nat, kind === 'weapons' ? p.k : kind, kind === 'armour' ? 2 : 1) + ' ' + (same.indexOf(p) + 1)
            : partName(nat, kind === 'weapons' ? p.k : kind, /^(armour|at|artillery|transport)$/.test(kind) ? liveOf(p.sq) : 1);
        });
        next++;
      }
    });
    var tanks = all.filter(function (sq) { return armOf(sq) === 'armour'; }).length, foot = all.filter(function (sq) { return armOf(sq) === 'infantry'; }).length;
    var P1 = PART[nation] || PART.us, day = whenOf(game.mapDef).date, company = tanks > foot ? P1.tanks : nation === 'ger' && day && day < 19421015 ? 'Schützen-Kompanie' : P1.formation;
    all.forEach(function (sq) {
      if (!sq.formationName) sq.formationName = company;
      if (sq.tmpl && !sq.campaignUid && TPL()[sq.tmpl] && sq.name === TPL()[sq.tmpl].name) sq.name = nameOf(sq.tmpl, day);
    });
    stampUids(all, T);
    return made;
  }
  /** A name for each squad that a plan can remember: its side, platoon and
   *  place in it. The campaign's own ids are kept. */
  function stampUids(all, T) {
    var n = {}, seen = {};
    all.forEach(function (sq) { if (sq.uid) seen[sq.uid] = true; });
    all.forEach(function (sq) {
      if (sq.uid) return;
      var k = sq.platoon, id;
      do { n[k] = (n[k] || 0) + 1; id = 'T' + T + '-' + k + '-' + n[k]; } while (seen[id]);
      sq.uid = id; seen[id] = true;
    });
  }

  /** THE CONTRACT: the side's groups, each with the squads that still have men
   *  in them, in the order they are commanded. */
  function groups(game, T) {
    var all = squadsOf(game, T);
    if (all.some(function (sq) { return sq.platoon === null || sq.platoon === undefined || !sq.platoonName || !sq.formationName || !sq.uid; })) {
      organise(game, T);
      all = squadsOf(game, T);
    }
    var by = {}, keys = [];
    all.forEach(function (sq) {
      var k = sq.platoon;
      if (!by[k]) { by[k] = { id: 'T' + T + '-' + k, name: sq.platoonName, arm: null, formation: sq.formationName, squads: [] }; keys.push(k); }
      by[k].squads.push(sq);
    });
    keys.sort(function (a, b) { return a - b; });
    return keys.map(function (k) {
      var g = by[k], c = {}, best = null, bn = 0;
      g.squads.forEach(function (sq) {
        // a platoon is what its squads are: its own headquarters does not make it one
        var a = armOf(sq), w = a === 'hq' ? 0.5 : 1;
        if ((c[a] = (c[a] || 0) + w) > bn) { bn = c[a]; best = a; }
      });
      g.arm = best || 'infantry';
      return g;
    });
  }

  window.Toe122 = {
    ARMS: ARMS, PART: PART, ACATS: ACATS,
    FORMATIONS: FORMATIONS, ATTACH: ATTACH, WINDOWS: W, SQUAD_WINDOWS: TW, FRONTS: FRONTS, DAYS: DAYS, UNDATED: UNDATED, ROLE_COL: ROLE_COL,
    formationIds: function () { return ORDER_F.slice(); }, attachIds: function () { return ORDER_A.slice(); },
    parseDate: parseDate, dateText: dateText, monthText: monthText, whenOf: whenOf, windowOfType: windowOfType, existed: existed, whyNot: whyNot, fireOk: fireOk, FIRE: FIRE,
    formationsFor: formationsFor, formationOk: formationOk, tanksOf: tanksOf, defaultFormation: defaultFormation, thereOf: thereOf, THERE: THERE,
    attachmentsFor: attachmentsFor, attachOk: attachOk, suggest: suggest, weigh: weigh, wave: wave, lineOf: lineOf, shareAtt: shareAtt, headsOf: headsOf, fit: fit, vehiclesOf: vehiclesOf, ladder: ladder, lentText: lentText,
    choice: choice, clean: clean, build: build, tally: tally, cutMen: cutMen, companyName: companyName, lay: lay,
    armyOf: armyOf, armOf: armOf, kindOf: kindOf, partName: partName, ord: ord,
    organise: organise, face: face, nameOf: nameOf, stampUids: stampUids, groups: groups, squadsOf: squadsOf,
  };
})();
