// Exercise catalogue. Names, cues and choices are written for this project;
// "q" is only the English name used to look up the animation on ExerciseDB.
// Row: id | muscle | equipment | level (1-3) | compound (1/0) | q | English name | Italian name | English cue | Italian cue
(root => {
  const rows = `
bench|chest|barbell|2|1|barbell bench press|Barbell bench press|Panca piana con bilanciere|Shoulder blades squeezed, feet on the floor, lower the bar to mid chest.|Scapole addotte, piedi a terra, porta il bilanciere a metà petto.
incline-db|chest|dumbbell|1|1|dumbbell incline bench press|Incline dumbbell press|Panca inclinata con manubri|Bench at about 30 degrees, lower until elbows are just below the bench.|Panca a circa 30 gradi, scendi finché i gomiti sono poco sotto la panca.
incline-bb|chest|barbell|2|1|barbell incline bench press|Incline barbell press|Panca inclinata con bilanciere|Bench at about 30 degrees, lower the bar to the upper chest.|Panca a circa 30 gradi, porta il bilanciere alla parte alta del petto.
incline-machine|chest|machine|1|1|lever incline chest press|Incline machine press|Chest press inclinata|Push up and forward without lifting the back from the pad.|Spingi in alto e in avanti senza staccare la schiena.
decline-db|chest|dumbbell|2|1|dumbbell decline bench press|Decline dumbbell press|Panca declinata con manubri|Secure the legs and lower to the bottom of the chest.|Blocca le gambe e scendi verso la parte bassa del petto.
chest-press|chest|machine|1|1|lever chest press|Machine chest press|Chest press|Set the seat so the handles are at mid chest.|Regola il sedile con le maniglie a metà petto.
pushup|chest|bodyweight|1|1|push-up|Push-up|Piegamenti sulle braccia|Body in a straight line; raise the hands on a bench if too hard.|Corpo in linea; alza le mani su una panca se è troppo difficile.
db-fly|chest|dumbbell|2|0|dumbbell fly|Dumbbell fly|Croci con manubri|Elbows slightly bent, stop when you feel the stretch.|Gomiti leggermente piegati, fermati quando senti l’allungamento.
cable-cross|chest|cable|1|0|cable cross-over|Cable crossover|Croci ai cavi|Move from the shoulders and keep the elbow angle fixed.|Muovi dalle spalle mantenendo fisso l’angolo del gomito.
dip|chest|bodyweight|3|1|chest dip|Chest dip|Dip per il petto|Lean forward and go down only as far as the shoulders allow.|Inclinati in avanti e scendi solo quanto le spalle permettono.
pulldown|back|cable|1|1|cable pulldown|Lat pulldown|Lat machine|Pull the elbows down to your sides, do not swing.|Porta i gomiti verso i fianchi, senza dondolare.
pullup|back|bodyweight|3|1|pull-up|Pull-up|Trazioni alla sbarra|Start with straight arms and bring the chin over the bar.|Parti a braccia tese e porta il mento sopra la sbarra.
bb-row|back|barbell|2|1|barbell bent over row|Barbell row|Rematore con bilanciere|Hinge at the hips with a neutral back, pull to the belly.|Busto inclinato con schiena neutra, tira verso l’addome.
db-row|back|dumbbell|1|1|dumbbell bent over row|Dumbbell row|Rematore con manubri|Keep the back flat and pull the elbows towards the hips.|Schiena piatta, porta i gomiti verso i fianchi.
seated-row|back|cable|1|1|cable seated row|Seated cable row|Pulley basso|Chest up; squeeze the shoulder blades at the end.|Petto in fuori; stringi le scapole a fine movimento.
machine-row|back|machine|1|1|lever seated row|Machine row|Rematore alla macchina|Keep the chest on the pad.|Tieni il petto appoggiato al cuscino.
inverted-row|back|bodyweight|1|1|inverted row|Inverted row|Rematore inverso|Under a low bar, body straight, pull the chest to it.|Sotto una sbarra bassa, corpo teso, porta il petto alla sbarra.
straight-pull|back|cable|2|0|cable straight arm pulldown|Straight-arm pulldown|Pulldown a braccia tese|Arms almost straight, bring the bar to the thighs.|Braccia quasi tese, porta la sbarra alle cosce.
ohp|shoulders|barbell|2|1|barbell seated overhead press|Overhead press|Military press con bilanciere|Tighten glutes and abs, do not arch the lower back.|Contrai glutei e addome, non inarcare la zona lombare.
db-press|shoulders|dumbbell|1|1|dumbbell seated shoulder press|Seated dumbbell press|Lento avanti con manubri|Back supported, lower to ear height.|Schiena appoggiata, scendi all’altezza delle orecchie.
machine-press|shoulders|machine|1|1|lever shoulder press|Machine shoulder press|Shoulder press alla macchina|Set the seat with the handles at shoulder height.|Regola il sedile con le maniglie all’altezza delle spalle.
lateral|shoulders|dumbbell|1|0|dumbbell lateral raise|Lateral raise|Alzate laterali|Raise to shoulder height without shrugging.|Sali all’altezza delle spalle senza alzare i trapezi.
rear-fly|shoulders|dumbbell|1|0|dumbbell rear lateral raise|Rear delt raise|Alzate posteriori|Torso bent forward, lead with the elbows.|Busto inclinato, guida il movimento con i gomiti.
rear-machine|shoulders|machine|1|0|lever seated reverse fly|Reverse machine fly|Reverse fly alla macchina|Open the arms without pulling with the back.|Apri le braccia senza tirare con la schiena.
cable-lateral|shoulders|cable|2|0|cable lateral raise|Cable lateral raise|Alzate laterali al cavo|One arm at a time, controlled on the way down.|Un braccio alla volta, controlla la discesa.
pike|shoulders|bodyweight|2|1|pike push up|Pike push-up|Piegamenti a V|Hips high, bring the head towards the floor.|Bacino alto, porta la testa verso il pavimento.
bb-curl|biceps|barbell|1|0|barbell curl|Barbell curl|Curl con bilanciere|Elbows still at your sides.|Gomiti fermi lungo i fianchi.
db-curl|biceps|dumbbell|1|0|dumbbell biceps curl|Dumbbell curl|Curl con manubri|Turn the palms up while curling.|Ruota i palmi verso l’alto mentre sali.
hammer|biceps|dumbbell|1|0|dumbbell hammer curl|Hammer curl|Curl a martello|Palms facing each other, no swinging.|Palmi che si guardano, senza slanci.
cable-curl|biceps|cable|1|0|cable curl|Cable curl|Curl al cavo|Keep tension at the bottom too.|Mantieni la tensione anche in basso.
chinup|biceps|bodyweight|3|1|chin-up|Chin-up|Trazioni presa supina|Palms towards you, lower slowly.|Palmi verso di te, scendi lentamente.
pushdown|triceps|cable|1|0|cable pushdown|Triceps pushdown|Push down ai cavi|Elbows at your sides, extend fully.|Gomiti ai fianchi, estendi del tutto.
skull|triceps|barbell|2|0|barbell lying triceps extension|Lying triceps extension|French press con bilanciere|Move only the forearms, lower behind the forehead.|Muovi solo gli avambracci, scendi dietro la fronte.
db-ext|triceps|dumbbell|1|0|dumbbell seated triceps extension|Overhead triceps extension|Estensioni sopra la testa|Elbows pointing up, do not flare them.|Gomiti rivolti in alto, senza allargarli.
close-bench|triceps|barbell|2|1|barbell close-grip bench press|Close-grip bench press|Panca presa stretta|Hands at shoulder width, elbows close to the body.|Mani larghe quanto le spalle, gomiti vicini al corpo.
bench-dip|triceps|bodyweight|1|0|bench dip (knees bent)|Bench dip|Dip su panca|Hands on the bench, shoulders down and back.|Mani sulla panca, spalle basse e indietro.
squat|quads|barbell|2|1|barbell full squat|Barbell squat|Squat con bilanciere|Brace, knees follow the toes, go as deep as you can with a neutral back.|Addome contratto, ginocchia in linea con le punte, scendi mantenendo la schiena neutra.
goblet|quads|dumbbell|1|1|dumbbell goblet squat|Goblet squat|Goblet squat|Hold one dumbbell at the chest, elbows inside the knees.|Manubrio al petto, gomiti all’interno delle ginocchia.
leg-press|quads|machine|1|1|sled 45° leg press|Leg press|Leg press 45°|Do not lift the hips or lock the knees.|Non staccare il bacino e non bloccare le ginocchia.
leg-ext|quads|machine|1|0|lever leg extension|Leg extension|Leg extension|Knee in line with the machine pivot.|Ginocchio allineato al perno della macchina.
lunge|quads|dumbbell|1|1|dumbbell lunge|Dumbbell lunge|Affondi con manubri|Long step, torso upright, back knee close to the floor.|Passo lungo, busto eretto, ginocchio dietro vicino a terra.
bw-squat|quads|bodyweight|1|1|bodyweight squat|Bodyweight squat|Squat a corpo libero|Arms forward, slow descent.|Braccia avanti, discesa lenta.
rdl|hamstrings|barbell|2|1|barbell romanian deadlift|Romanian deadlift|Stacco rumeno|Push the hips back with the bar close to the legs.|Spingi indietro il bacino con il bilanciere vicino alle gambe.
db-rdl|hamstrings|dumbbell|1|1|dumbbell romanian deadlift|Dumbbell Romanian deadlift|Stacco rumeno con manubri|Soft knees, flat back, feel the hamstrings stretch.|Ginocchia morbide, schiena piatta, senti allungare i femorali.
lying-curl|hamstrings|machine|1|0|lever lying leg curl|Lying leg curl|Leg curl sdraiato|Hips stay on the pad.|Il bacino resta appoggiato.
seated-curl|hamstrings|machine|1|0|lever seated leg curl|Seated leg curl|Leg curl seduto|Control the return.|Controlla il ritorno.
ball-curl|hamstrings|bodyweight|2|0|inverse leg curl (bench support)|Nordic curl|Nordic curl|Anchor the ankles and lower as slowly as you can.|Blocca le caviglie e scendi il più lentamente possibile.
hip-thrust|glutes|barbell|1|1|barbell glute bridge|Barbell hip thrust|Hip thrust con bilanciere|Chin tucked, finish with hips fully extended.|Mento raccolto, chiudi con il bacino completamente esteso.
deadlift|glutes|barbell|3|1|barbell deadlift|Deadlift|Stacco da terra|Bar over mid-foot, neutral back, push the floor away.|Bilanciere sopra metà piede, schiena neutra, spingi il pavimento.
kickback|glutes|cable|1|0|cable standing hip extension|Cable hip extension|Slanci dei glutei al cavo|Do not arch the back.|Non inarcare la schiena.
bridge|glutes|bodyweight|1|0|low glute bridge on floor|Glute bridge|Ponte per i glutei|Press through the heels and squeeze at the top.|Spingi sui talloni e contrai in alto.
split-squat|glutes|dumbbell|2|1|dumbbell single leg split squat|Bulgarian split squat|Squat bulgaro|Rear foot on a bench, lean slightly forward.|Piede dietro su panca, busto leggermente avanti.
calf-machine|calves|machine|1|0|lever standing calf raise|Standing calf raise|Calf in piedi alla macchina|Full stretch at the bottom, pause at the top.|Allunga bene in basso, pausa in alto.
calf-seated|calves|machine|1|0|lever seated calf raise|Seated calf raise|Calf seduto|Slow and complete repetitions.|Ripetizioni lente e complete.
calf-db|calves|dumbbell|1|0|dumbbell standing calf raise|Dumbbell calf raise|Calf con manubri|Toes on a step, heels free.|Punte su un gradino, talloni liberi.
calf-bw|calves|bodyweight|1|0|bodyweight standing calf raise|Bodyweight calf raise|Calf a corpo libero|One leg at a time to make it harder.|Una gamba alla volta per renderlo più difficile.
crunch|abs|bodyweight|1|0|crunch floor|Crunch|Crunch a terra|Curl the ribs towards the pelvis, do not pull the neck.|Avvicina le costole al bacino, senza tirare il collo.
plank|abs|bodyweight|1|0|front plank|Plank|Plank|Straight line from head to heels, breathe.|Linea retta dalla testa ai talloni, respira.
leg-raise|abs|bodyweight|3|0|hanging leg raise|Hanging leg raise|Sollevamento gambe alla sbarra|Roll the pelvis up without swinging.|Porta su il bacino senza dondolare.
dead-bug|abs|bodyweight|1|0|dead bug|Dead bug|Dead bug|Lower back pressed to the floor.|Zona lombare aderente al pavimento.
cable-crunch|abs|cable|2|0|cable kneeling crunch|Cable crunch|Crunch al cavo|Flex the spine, hips stay still.|Fletti la colonna, il bacino resta fermo.
`;
  const list = rows.trim().split('\n').map(row => {
    const [id, muscle, equipment, level, compound, q, en, it, cueEn, cueIt] = row.split('|');
    return { id, muscle, equipment, level: +level, compound: compound === '1', q, name: [en, it], cue: [cueEn, cueIt] };
  });
  if (typeof module !== 'undefined') module.exports = list;
  else root.CATALOG = list;
})(this);
