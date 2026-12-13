// ============================================================
// GOBBLE GRAND PRIX — game data: turkeys, tracks, dialog
// ============================================================

const TURKEYS = [
  {
    id: 'sir', name: 'Sir Gobbles', jp: 'サー・ゴブルズ', title: 'The Pompous Champion',
    personality: 'A pompous old champion who never stops mentioning his seven trophies.',
    catchphrase: 'Seven-time champion, darling. Do try to keep up.',
    stats: { speed: 6, accel: 6, handling: 6 },
    ui: '#f2b632',
    colors: { body: 0x8a4f2b, chest: 0xb0703f, wing: 0x6a3a1e, head: 0xcfe3f2, iris: 0x2f63d6,
      tail: ['#5a3018', '#e0902f', '#fff0c8'], snood: 0xe8384f }
  },
  {
    id: 'dash', name: 'Drumstick Dash', jp: 'ドラムスティック・ダッシュ', title: 'The Hyper Speedster',
    personality: 'A hyperactive speed demon who talks fast, runs faster and steers... eventually.',
    catchphrase: "Can't baste what you can't catch!",
    stats: { speed: 9, accel: 6, handling: 3 },
    ui: '#ff4d2e',
    colors: { body: 0xe8552b, chest: 0xff8f45, wing: 0xc23a1f, head: 0xffe2c8, iris: 0xe0261c,
      tail: ['#c42a18', '#ff9a1f', '#ffe14a'], snood: 0xff3a5a }
  },
  {
    id: 'granny', name: 'Granny Giblets', jp: 'グラニー・ギブレッツ', title: 'The Wise Old Hen',
    personality: 'Wise, steady and unflappable. Corners like she is on rails, starts like she is on a nap.',
    catchphrase: 'Slow and steady wins the gravy, sweetie.',
    stats: { speed: 6, accel: 3, handling: 9 },
    ui: '#a77bd6',
    colors: { body: 0xb9a6c9, chest: 0xe7deec, wing: 0x9a86ad, head: 0xf2e8ef, iris: 0x7a4fc0,
      tail: ['#6d4f93', '#c7a8e0', '#fff6ff'], snood: 0xf06a8a }
  },
  {
    id: 'tom', name: 'Tofu Tom', jp: 'トーフ・トム', title: 'The Nervous Runner',
    personality: 'A jittery turkey running for the trophy and, mostly, for his life. Off the menu, on the track.',
    catchphrase: "If I win, I'm NOT dinner. Right? RIGHT?!",
    stats: { speed: 4, accel: 9, handling: 5 },
    ui: '#5fbf5a',
    colors: { body: 0xf1e7cf, chest: 0xfffaf0, wing: 0xdccfae, head: 0xfff3df, iris: 0x2f9e4f,
      tail: ['#3f8a3c', '#8ad16a', '#e2f7b0'], snood: 0xff7d8f }
  }
];

const TRACKS = [
  {
    id: 'farm', name: 'Farmyard Frenzy', jp: 'ファームヤード・フレンジー',
    blurb: 'Dirt lanes loop the big red barn, past the cornfield and the windmill.',
    hazard: 'Hay bales and mud puddles', hazardDesc: 'Bales stop you cold. Mud bogs you down.',
    ui: '#7bc043', scale: 0.85, hw: 9,
    points: [[0, -150], [120, -150], [190, -110], [200, -30], [150, 20], [90, 30], [60, 80], [90, 140], [40, 190], [-60, 190], [-150, 150], [-190, 60], [-170, -60], [-110, -130]],
    hazards: [
      { type: 'hay', t: 0.105, off: -4 }, { type: 'hay', t: 0.185, off: 5 }, { type: 'hay', t: 0.37, off: 0 },
      { type: 'hay', t: 0.55, off: -5.5 }, { type: 'hay', t: 0.552, off: 5.5 }, { type: 'hay', t: 0.81, off: 3 },
      { type: 'mud', t: 0.25, off: 2, r: 5 }, { type: 'mud', t: 0.455, off: -3, r: 5.5 },
      { type: 'mud', t: 0.68, off: 0, r: 6 }, { type: 'mud', t: 0.885, off: -4, r: 4.5 }
    ],
    items: [0.06, 0.41, 0.73]
  },
  {
    id: 'kitchen', name: "Grandma's Kitchen", jp: 'おばあちゃんのキッチン',
    blurb: "A tablecloth runner across Grandma's countertop, between giant pies and gravy boats.",
    hazard: 'Rolling cranberries and gravy spills', hazardDesc: 'Cranberries roll across the cloth. Gravy sends you spinning.',
    ui: '#e8553e', scale: 1.0, hw: 8.5,
    points: [[0, -120], [110, -120], [150, -90], [155, -20], [134, 14], [152, 54], [150, 110], [110, 140], [0, 140], [-60, 110], [-60, 60], [-120, 40], [-150, 0], [-150, -80], [-110, -120]],
    hazards: [
      { type: 'cranberry', t: 0.15, phase: 0 }, { type: 'cranberry', t: 0.325, phase: 1.7 },
      { type: 'cranberry', t: 0.5, phase: 3.1 }, { type: 'cranberry', t: 0.625, phase: 0.8 },
      { type: 'cranberry', t: 0.83, phase: 2.4 },
      { type: 'gravy', t: 0.235, off: -3, r: 4.5 }, { type: 'gravy', t: 0.42, off: 4, r: 4 },
      { type: 'gravy', t: 0.72, off: -2, r: 5 }, { type: 'gravy', t: 0.905, off: 3, r: 4 }
    ],
    items: [0.07, 0.37, 0.67]
  },
  {
    id: 'parade', name: 'Thanksgiving Day Parade', jp: 'サンクスギビング・パレード',
    blurb: 'Closed-off city streets, cheering crowds and giant balloons drifting overhead.',
    hazard: 'Giant balloon shadows and confetti', hazardDesc: 'Balloons bonk anyone in their shadow. Confetti cannons blind you.',
    ui: '#3a8dde', scale: 0.9, hw: 9.5,
    points: [[-100, -130], [0, -130], [100, -130], [150, -115], [165, -70], [165, 0], [165, 60], [150, 100], [110, 115], [60, 115], [30, 95], [20, 50], [0, 25], [-40, 20], [-80, 30], [-110, 60], [-140, 90], [-175, 80], [-185, 30], [-180, -60], [-165, -110], [-140, -128]],
    hazards: [
      { type: 'balloon', t0: 0.1, t1: 0.25, model: 'pumpkin', speed: 0.11 },
      { type: 'balloon', t0: 0.44, t1: 0.58, model: 'gravyboat', speed: 0.12 },
      { type: 'balloon', t0: 0.73, t1: 0.87, model: 'corn', speed: 0.1 },
      { type: 'confetti', t: 0.2, side: 1, phase: 0 }, { type: 'confetti', t: 0.375, side: -1, phase: 2 },
      { type: 'confetti', t: 0.655, side: 1, phase: 4 }, { type: 'confetti', t: 0.92, side: -1, phase: 1 }
    ],
    items: [0.05, 0.33, 0.62]
  },
  {
    id: 'pumpkin', name: 'Pumpkin Patch at Dusk', jp: 'たそがれのパンプキン畑',
    blurb: 'Winding dirt paths through the patch as the sun goes down. Follow the lanterns.',
    hazard: 'Rolling pumpkins in low light', hazardDesc: 'Pumpkins roll out of the dark. Lanterns are your only guide.',
    ui: '#ff8a1f', scale: 0.85, hw: 9,
    points: [[0, -140], [80, -150], [140, -120], [150, -60], [110, -20], [140, 30], [170, 90], [130, 150], [60, 150], [30, 100], [-16, 84], [-52, 128], [-100, 160], [-160, 120], [-150, 50], [-112, 14], [-140, -40], [-120, -110], [-60, -140]],
    hazards: [
      { type: 'pumpkin', t: 0.1, phase: 0 }, { type: 'pumpkin', t: 0.22, phase: 1.3 }, { type: 'pumpkin', t: 0.35, phase: 2.6 },
      { type: 'pumpkin', t: 0.48, phase: 0.6 }, { type: 'pumpkin', t: 0.6, phase: 1.9 }, { type: 'pumpkin', t: 0.745, phase: 3.2 },
      { type: 'pumpkin', t: 0.865, phase: 0.3 }
    ],
    items: [0.05, 0.29, 0.55, 0.8]
  }
];

// Pre-race exchanges: [speakerId, line]
const PRE_RACE = {
  farm: [
    [['sir', 'Ah, the old farmyard. I won my very first trophy here, you know.'],
     ['dash', 'Yeah-yeah-we-KNOW! You tell us every year! Can we GO already?!'],
     ['granny', 'Mind the mud puddles, dearies. They stick to you like cold gravy.'],
     ['tom', "Is the farmer holding a roasting pan?! ...Oh. It's a bucket. Phew."]],
    [['tom', "The farmer just said 'big dinner tonight.' Totally normal. Totally fine."],
     ['dash', 'Relax, Tom! Nobody catches a turkey going THIS fast!'],
     ['sir', 'Speed without grace is merely noise, young Dash.'],
     ['granny', "Hay bales don't move, sweeties. But you'd better."]]
  ],
  kitchen: [
    [['granny', 'My kitchen, my rules. No running... oh, fine. Just this once.'],
     ['sir', 'A countertop course! How deliciously sophisticated.'],
     ['tom', 'Is that oven preheating?! WHO IS PREHEATING THE OVEN?!'],
     ['dash', "It's for PIE, Tom! Now watch out for the rolling cranberries!"]],
    [['dash', "Gravy on the counter? That's not a spill, that's a SLIP-N-SLIDE!"],
     ['granny', "I mopped this counter twice, Dash. Don't you dare smudge it."],
     ['tom', "I'll stay as far from the roasting pan as turkey-ly possible."],
     ['sir', 'Cranberries at twelve o’clock! Rather tart obstacles, what?']]
  ],
  parade: [
    [['sir', 'The Parade! Finally, a crowd worthy of my magnificence.'],
     ['dash', "Look at those giant balloons! I'm gonna race their shadows!"],
     ['tom', 'Why is there a giant gravy boat balloon?! Is that a WARNING?!'],
     ['granny', 'Wave to the crowd, dears. And mind those confetti cannons.']],
    [['dash', 'Confetti! Balloons! Marching bands! BEST. DAY. EVER!'],
     ['tom', 'Every float here is food. Every. Single. One.'],
     ['granny', 'Stay out of the balloon shadows, sweetie. They bonk.'],
     ['sir', 'Darlings, the cameras are rolling. Do let me win gracefully.']]
  ],
  pumpkin: [
    [['granny', 'Dusk already? These old eyes see better than you think, dearies.'],
     ['tom', 'Why is it so dark? Why are the pumpkins ROLLING? Why is that one SMILING?!'],
     ['dash', 'Pumpkins can’t catch me! NOTHING can catch me!'],
     ['sir', 'A moonlit race. Splendid. My feathers positively glow.']],
    [['sir', 'These winding paths separate champions from... dessert.'],
     ['tom', "DESSERT?! Who said dessert?! Is it pie?! Is it ME?!"],
     ['granny', 'Deep breaths, Tom. Follow the lanterns and mind the pumpkins.'],
     ['dash', 'Last one to the finish is pie filling! ...Kidding! GO GO GO!']]
  ]
};

// In-race lines. Location hazard lines are "kind|text"; kind '*' fits any hazard there.
const LINES = {
  sir: {
    any: {
      overtake: ['Pardon me, peasant poultry!', 'Make way for the champion!', 'Ta-ta! Do admire my tail feathers.', 'Precisely as I planned.'],
      overtaken: ['I say! How frightfully rude!', 'Poppycock! A mere setback!', 'Have you no respect for your elders?!'],
      hazard: ['My dignity! My feathers!', 'That was NOT in the brochure!', 'Unhand me, you ruffian!'],
      powerup: ['Ah, a gift fit for royalty.', 'Splendid! Most splendid!', 'Naturally, fortune favors me.'],
      blocked: ['Ha! The shield of a champion!', 'Not today, you common hazard!'],
      finalLap: ['Final lap! Polish the trophy, butler!', 'One more lap, then cider and applause.'],
      win: ['As expected. EIGHT-time champion!', 'Applause is customary, darlings.'],
      lose: ['The judges shall hear of this!', 'I was... letting you win. Obviously.']
    },
    farm: {
      overtake: ['Out of the way, barnyard riffraff!', "I've won on this farm since you were an egg!"],
      overtaken: ['Passed beside a pig pen? The indignity!'],
      hazard: ['hay|A hay bale! Who stacked that, a goose?!', 'mud|Mud on my monocle! Unthinkable!', 'mud|This puddle has ruined my finest feathers!'],
      powerup: ['Even the farmyard knows royalty when it sees it.'],
      finalLap: ['Last lap! Cue the rooster fanfare!'],
      finish: ['Back to the barn for a well-earned nap.']
    },
    kitchen: {
      overtake: ["Excuse me, I'm the centerpiece of this table!", 'Step aside, you crumb!'],
      overtaken: ['Passed on a countertop! How common!'],
      hazard: ['cranberry|Assaulted by a cranberry! How TART!', 'gravy|Gravy?! This is a forty-feather coat!', 'cranberry|Fruit has no business rolling about!'],
      powerup: ['A gift from the pantry. How civilized.'],
      finalLap: ['Final lap! Set a place for victory!'],
      finish: ['Finish line reached. Napkin, please.']
    },
    parade: {
      overtake: ["Wave to the cameras, I'm passing!", 'The crowd adores me! Obviously!'],
      overtaken: ['Not in front of the TV cameras!'],
      hazard: ['balloon|Bonked by a balloon! Call my lawyer!', "confetti|Confetti in my monocle! I can't see my own glory!", 'balloon|That balloon has no manners!'],
      powerup: ['The crowd has thrown me a gift!'],
      finalLap: ['Final lap! Strike up the marching band!'],
      finish: ['And THAT, darlings, is how one parades.']
    },
    pumpkin: {
      overtake: ["Pardon me, there's moonlight to bask in!", 'Even in the dark, I shine!'],
      overtaken: ['Passed in the dark! Cowardly... and clever!'],
      hazard: ['pumpkin|A pumpkin! Rolling! At ME!', 'pumpkin|Unhand me, you gourd hooligan!', "*|I can't see a thing! Fetch a candle!"],
      powerup: ['Ah, a little light in the darkness. Me.'],
      finalLap: ['Final lap! The moon is watching, darlings!'],
      finish: ['A moonlit triumph. Or near enough.']
    }
  },
  dash: {
    any: {
      overtake: ['ZOOM! See ya, slowpoke!', 'Eat my dust! ...Not literally!', "Can't stop! Won't stop!", "Passing left! And right! I'm everywhere!"],
      overtaken: ['WHAT?! How?! HOW?!', "Hey! That's MY lane!", 'Nobody passes Dash! ...Except you, I guess.'],
      hazard: ['WHOA-WHOA-WHOA!', 'I meant to do that! Totally!', 'Ow ow ow, but FAST ow!'],
      powerup: ['OOOH shiny! Gimme!', 'Power-up! Turbo gobble mode!', 'YES! More speed! MORE!'],
      blocked: ['Ha! Bounced right off!', 'Shield says NOPE!'],
      finalLap: ['FINAL LAP! MAXIMUM GOBBLE!', 'Last lap! My drumsticks are ON FIRE!'],
      win: ['WOOO! Fastest bird alive!', 'Did you blink? You missed me winning!'],
      lose: ['Rematch! Rematch! REMATCH!', 'I was so fast I lapped myself. Kinda.']
    },
    farm: {
      overtake: ['Faster than a chicken crossing the road!', 'Barnyard? More like BARN-ZOOM!'],
      overtaken: ["Did a tractor just pass me?! Oh. It's you."],
      hazard: ['hay|HAY! I mean, HEY! Who put that there?!', 'mud|Mud! My speedy feet are soup!', "mud|Splat! I'm a mud pie now!"],
      powerup: ['Farm-fresh power-up! Delicious speed!'],
      finalLap: ['Last lap! Fastest feathers on the farm!'],
      finish: ['Done! Can I run it again? Like, NOW?']
    },
    kitchen: {
      overtake: ['Zipping past like hot gravy!', 'Counter-clockwise? Counter-FAST-wise!'],
      overtaken: ['Hey! No cutting in line at the buffet!'],
      hazard: ['cranberry|Cranberry to the face! TART!', 'gravy|Wheee! Gravy slide! ...Help!', "gravy|I'm sliding like butter on a hot roll!"],
      powerup: ['Kitchen snack! Fuel up!'],
      finalLap: ["Final lap! I'm cooking with gas!"],
      finish: ['That was faster than a microwave!']
    },
    parade: {
      overtake: ["Look, Mom, I'm on TV!", 'Faster than the marching band!'],
      overtaken: ['Hey, no passing during my close-up!'],
      hazard: ['balloon|BONK! That balloon came outta nowhere!', "confetti|Confetti! Can't see! Still going fast!", "confetti|Party in my eyes! Can't see a thing!"],
      powerup: ['Parade prize! Speed it up!'],
      finalLap: ['Last lap! Cue the fireworks!'],
      finish: ['Best parade EVER! Again! Again!']
    },
    pumpkin: {
      overtake: ['Zoom! Like a shooting star!', "Can't see me in the dark if I'm THIS fast!"],
      overtaken: ["Who's that?! I can't see who passed me!"],
      hazard: ['pumpkin|Pumpkin! PUMPKIN! Ow, pumpkin!', 'pumpkin|Bowled over by a gourd!', '*|Too dark! Is this the track? Is that a tree?!'],
      powerup: ['Glowing goodies! Gimme!'],
      finalLap: ['Final lap! Moon, light my way!'],
      finish: ['Done! Can we race at midnight next?']
    }
  },
  granny: {
    any: {
      overtake: ['Pardon me, sweetie. Coming through.', 'Slow and steady, dear!', "Granny's got places to be!", "Don't mind me, just passing."],
      overtaken: ["Oh, aren't you a speedy one!", 'Youngsters. Always in a hurry.', 'Enjoy it while it lasts, dear.'],
      hazard: ['Oh, my stars!', "Well, that's going in my diary.", 'Goodness gracious, my hip!'],
      powerup: ['Ooh, a little treat for Granny!', 'Just like Grandpa used to find.', "Don't mind if I do, dear."],
      blocked: ['Granny came prepared, sweetie.', "Shield up. I've seen it all before."],
      finalLap: ['Last lap. Time to stop being polite.', "Final lap, dearies. Granny's warmed up."],
      win: ['Slow and steady wins the gravy, sweetie.', "Experience, darlings. Can't buy it at the store."],
      lose: ['Good race, dears. Who wants pie?', "I let you win. Granny's generous."]
    },
    farm: {
      overtake: ["I've walked this farm for forty Thanksgivings, dear.", 'Mind your manners and your lane!'],
      overtaken: ['Go on, dear. The mud will slow you down.'],
      hazard: ["hay|Oof! That hay bale wasn't there in my day.", "mud|Mud! I'll need three baths and a nap.", 'mud|Sticky as my cranberry jam, this mud.'],
      powerup: ['A gift from the harvest. How thoughtful.'],
      finalLap: ["Last lap. Let's bring the cows home."],
      finish: ["Lovely run. Now, who's helping with the dishes?"]
    },
    kitchen: {
      overtake: ['My kitchen, sweetie. I know every crumb.', "Out of my way, I've got pies in the oven!"],
      overtaken: ['No running in my kitchen! ...Oh, fine.'],
      hazard: ['cranberry|Who left the cranberries out?!', 'gravy|My gravy! On my clean counter!', "gravy|Oh dear, I'm skating like it's 1952!"],
      powerup: ['Found it behind the flour jar!'],
      finalLap: ['Last lap, then everybody wash your feet.'],
      finish: ["And that's how you clean a counter. With speed!"]
    },
    parade: {
      overtake: ["Wave to the grandkids, dear! I'm passing!", "I've marched in sixty parades, sweetie."],
      overtaken: ['Show-off. The cameras love you, dear.'],
      hazard: ['balloon|Bonked by a balloon! At my age!', "confetti|Confetti! I'll be picking it out of my bun for weeks!", 'balloon|Those balloons need a better driver.'],
      powerup: ['Ooh, a parade souvenir!'],
      finalLap: ["Final lap. Granny's doing a victory wave."],
      finish: ['What a lovely parade. My feet are sore.']
    },
    pumpkin: {
      overtake: ['These old eyes see fine in the dark, dear!', 'Follow the lanterns, sweetie. Or follow me!'],
      overtaken: ["Careful in the dark, dear! Don't trip!"],
      hazard: ['pumpkin|A rolling pumpkin! Rude little gourd!', 'pumpkin|Oh my, that one would make three pies.', '*|Where did I put my reading glasses?!'],
      powerup: ['A little lantern of luck for Granny.'],
      finalLap: ['Last lap. The moon and I go way back.'],
      finish: ['A peaceful moonlit stroll. Mostly.']
    }
  },
  tom: {
    any: {
      overtake: ['Sorry! Sorry! Excuse me! Sorry!', 'I passed someone! Is that allowed?!', "Can't catch me, can't cook me!", 'Running for the trophy! And my life!'],
      overtaken: ["Please don't leave me alone out here!", "Wait for me! The farmer's watching!", "Okay, okay, don't panic..."],
      hazard: ['AAAH! Is this how it ends?!', "I'm okay! I'm okay! Not stuffing!", 'Why does this always happen to me?!'],
      powerup: ['Oh thank goodness. A lucky charm!', "A power-up! Maybe I WON'T be dinner!", 'Protect me, magic power-up!'],
      blocked: ["The shield worked! I'm saved!", 'Phew! Not today, danger!'],
      finalLap: ['Last lap! Run, Tom, RUN!', 'Final lap! Stay off the menu!'],
      win: ["I WON! Does this mean I'm not dinner?!", 'Victory! Please write NOT FOOD on my trophy!'],
      lose: ["I lost... but I'm still not dinner! Win-win!", 'At least nobody basted me.']
    },
    farm: {
      overtake: ['Gotta get away from that farmhouse!', "Passing! The farmer can't catch me here!"],
      overtaken: ["Don't leave me near the barn! The farmer has a NAPKIN!"],
      hazard: ['hay|A hay bale! Is it a trap?!', 'mud|Mud! Do I look marinated?!', 'mud|Ugh, mud! Like being dunked in gravy!'],
      powerup: ['Thank you, barn spirits!'],
      finalLap: ['Last lap! Far, far away from the farmhouse!'],
      finish: ['I finished! And the farmer waved. Friendly wave?']
    },
    kitchen: {
      overtake: ['Gotta get away from that oven!', 'Passing! Out of the kitchen! Please!'],
      overtaken: ["Wait! Don't leave me next to the roasting pan!"],
      hazard: ['cranberry|Cranberries! Am I being GARNISHED?!', "gravy|GRAVY?! I'm not ready to be served!", 'gravy|Sliding toward the oven! NO NO NO!'],
      powerup: ['Thank you, pantry! I owe you one!'],
      finalLap: ['Last lap! The kitchen door is RIGHT THERE!'],
      finish: ['Out of the kitchen alive! Best race ever!']
    },
    parade: {
      overtake: ['Hide me in the crowd! Passing!', 'Faster than the gravy boat balloon!'],
      overtaken: ["Don't leave me! That balloon looks hungry!"],
      hazard: ['balloon|The giant balloon is chasing me!', 'confetti|Confetti! Is this... seasoning?!', 'confetti|Am I being sprinkled?! Am I a dish now?!'],
      powerup: ['A parade gift! Maybe the crowd likes me!'],
      finalLap: ['Last lap! Somebody cheer for the tofu guy!'],
      finish: ["Millions saw me finish. I'm a racer, not a roast!"]
    },
    pumpkin: {
      overtake: ['Ahh! Passing! In the dark! So scary!', "Sorry for passing, please don't haunt me!"],
      overtaken: ["Don't leave me alone with the pumpkins!"],
      hazard: ['pumpkin|THE PUMPKINS ARE ATTACKING!', "pumpkin|That jack-o'-lantern winked at me!", "*|So dark! Is that a fork?! Oh, it's a twig."],
      powerup: ['A glowing power-up! Safe at last!'],
      finalLap: ['Last lap! Follow the lanterns, Tom!'],
      finish: ['I survived the pumpkin patch! Nobody tell the pie!']
    }
  }
};

const ITEMS = {
  boost: { name: 'Cornbread Boost', short: 'Boost' },
  shield: { name: 'Feather Shield', short: 'Shield' },
  slick: { name: 'Gravy Slick', short: 'Slick' }
};
