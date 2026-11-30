// Volunteer training library. Each module: short lessons, a quiz (80% to pass) and sources.
// Medical and safety steps follow the official guidance linked in each module.
// Not a substitute for certified CPR and first aid training.

const S = {
  cpr: { title: "American Heart Association, What is CPR", url: "https://cpr.heart.org/resources/what-is-cpr" },
  choking: { title: "American Red Cross, Adult and child choking", url: "https://www.redcross.org/take-a-class/resources/learn-first-aid/adult-child-choking" },
  seizure: { title: "CDC, First aid for seizures", url: "https://www.cdc.gov/epilepsy/first-aid-for-seizures/index.html" },
  allergy: { title: "Mayo Clinic, Anaphylaxis first aid", url: "https://www.mayoclinic.org/first-aid/first-aid-anaphylaxis/basics/ART-20056608" },
  heat: { title: "CDC NIOSH, Heat-related illnesses", url: "https://www.cdc.gov/niosh/heat-stress/about/illnesses.html" },
  lightning: { title: "National Weather Service, Lightning safety", url: "https://www.weather.gov/safety/lightning-safety-overview" },
  tornado: { title: "National Weather Service, Tornado safety", url: "https://www.weather.gov/wrn/tornado-sm" },
  overdose: { title: "CDC, What to do if you think someone is overdosing", url: "https://www.cdc.gov/stop-overdose/response/index.html" },
  lifeline: { title: "NAMI, 988 Suicide and Crisis Lifeline", url: "https://nami.org/988" },
  food: { title: "FoodSafety.gov, 4 steps to food safety", url: "https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety" },
  childTx: { title: "Texas DFPS, Report child abuse", url: "https://dfps.texas.gov/Child_Protection/Child_Safety/report_abuse.asp" },
  classes: { title: "American Red Cross, First aid and CPR classes", url: "https://www.redcross.org/take-a-class" },
};

export const MODULES = [
  {
    id: "emergency", title: "Medical emergencies", minutes: 8, group: "Safety", core: true,
    summary: "What to do if someone collapses, chokes, has a seizure or a severe allergic reaction.",
    lessons: [
      { heading: "First, call 911", points: [
        "If someone is hurt or sick and you're not sure, call 911. Dispatchers will tell you what to do.",
        "Tell your site lead right away, and send someone to meet the ambulance at the door.",
        "Know where the first aid kit and the AED (the defibrillator) are before your shift starts.",
      ] },
      { heading: "Someone collapses and isn't breathing normally", points: [
        "Call 911, or have someone else call, and ask someone to bring the AED.",
        "Push hard and fast in the center of the chest: 100 to 120 pushes a minute, at least 2 inches deep. This is Hands-Only CPR.",
        "Use the AED as soon as it arrives. Turn it on and follow its voice. You don't need training to use one.",
        "Keep going until help takes over or the person starts breathing.",
      ] },
      { heading: "Someone is choking", points: [
        "If they can cough or talk, let them cough. Stay with them.",
        "If they can't cough, talk or breathe, call 911. Give 5 firm back blows between the shoulder blades, then 5 abdominal thrusts (fist above the belly button, pull in and up).",
        "Keep alternating 5 and 5 until the object comes out or they become unresponsive. If they become unresponsive, start CPR.",
        "For someone who is pregnant or very large, use chest thrusts instead of abdominal thrusts.",
      ] },
      { heading: "Someone has a seizure", points: [
        "Stay calm and stay with them. Move hard or sharp things out of the way. Time the seizure.",
        "Ease them to the floor, put something soft under their head and roll them onto their side.",
        "Never hold them down and never put anything in their mouth.",
        "Call 911 if it lasts more than 5 minutes, another seizure follows, they're hurt, they have trouble breathing or don't wake up, it happens in water, or it's their first seizure.",
      ] },
      { heading: "A severe allergic reaction", points: [
        "Signs: swelling of the face, lips or throat, trouble breathing, hives, dizziness or fainting.",
        "Call 911 right away. Ask if they carry an epinephrine auto-injector and help them use it (usually pressed into the outer thigh).",
        "Have them lie still on their back. If they vomit, turn them on their side. Don't give them anything to drink.",
        "Food allergies matter at food events. Keep ingredient labels with the food you serve.",
      ] },
    ],
    quiz: [
      { q: "Someone collapses and isn't breathing normally. What comes first?", options: ["Look for their emergency contact", "Call 911 and start chest compressions", "Give them water", "Wait to see if they wake up"], answer: 1, why: "Call 911 (or have someone call) and start Hands-Only CPR right away." },
      { q: "How fast should you push during Hands-Only CPR?", options: ["About 60 a minute", "100 to 120 a minute", "200 a minute", "As slowly as you can"], answer: 1, why: "The American Heart Association says 100 to 120 compressions a minute, at least 2 inches deep." },
      { q: "An adult is choking and can't cough or speak. What do you do?", options: ["Give them water", "Alternate 5 back blows and 5 abdominal thrusts, and call 911", "Pat them gently on the back", "Have them lie down"], answer: 1, why: "The Red Cross teaches 5 back blows, then 5 abdominal thrusts, repeated until the object comes out." },
      { q: "During a seizure, you should:", options: ["Hold them still", "Put a spoon in their mouth", "Clear the area, cushion their head and time it", "Splash water on their face"], answer: 2, why: "Never hold someone down or put anything in their mouth. Keep them safe and time it." },
      { q: "When should you call 911 for a seizure?", options: ["Only if they ask", "If it lasts more than 5 minutes or it's their first one", "Never", "Only if it happens twice in a day"], answer: 1, why: "CDC guidance includes seizures over 5 minutes, repeated seizures, injury, trouble breathing and first-ever seizures." },
    ],
    sources: [S.cpr, S.choking, S.seizure, S.allergy, S.classes],
  },
  {
    id: "weather", title: "Heat and severe weather", minutes: 6, group: "Safety", core: true,
    summary: "Spot heat illness early, and know where to go when storms or tornadoes hit.",
    lessons: [
      { heading: "Heat exhaustion", points: [
        "Signs: heavy sweating, headache, dizziness, nausea, weakness, thirst.",
        "Move them somewhere cool, have them sip cool water, loosen extra clothing and cool them with wet cloths.",
        "Get them checked by a medical provider. Have someone stay with them.",
      ] },
      { heading: "Heat stroke is an emergency", points: [
        "Signs: confusion, slurred speech, passing out, seizures, very high body temperature, hot skin.",
        "Call 911 right away. Stay with them.",
        "Cool them fast: shade, remove outer clothing, soak them with cool water, cold wet cloths or ice on the head, neck, armpits and groin.",
      ] },
      { heading: "Prevent it", points: [
        "Drink water before you're thirsty, take breaks in the shade, and wear light clothing and sunscreen.",
        "Watch each other. People with heat illness often don't notice their own confusion.",
      ] },
      { heading: "Lightning", points: [
        "When thunder roars, go indoors. If you can hear thunder, you're close enough to be struck.",
        "Safe places: a sturdy building or a hard-topped car. Tents, picnic shelters and sheds are not safe.",
        "Wait 30 minutes after the last thunder before going back outside.",
        "Lightning victims don't carry a charge. It's safe to touch them. Call 911 and start CPR if needed.",
      ] },
      { heading: "Tornadoes", points: [
        "A watch means be ready. A warning means take shelter now.",
        "Go to a basement or a small interior room on the lowest floor, away from windows.",
        "Don't shelter under an overpass or stay in a car.",
        "Agree on a meeting spot with your group before the event.",
      ] },
    ],
    quiz: [
      { q: "A volunteer is confused and slurring words on a hot day. What do you do?", options: ["Give them a sports drink and keep working", "Call 911 and cool them down fast", "Let them sit in a car with the windows up", "Tell them to go home"], answer: 1, why: "Confusion and slurred speech are signs of heat stroke, a medical emergency." },
      { q: "You hear thunder during an outdoor event. What's the rule?", options: ["Keep going until it rains", "Go indoors to a sturdy building or hard-topped car", "Stand under a tree", "Go into the tent"], answer: 1, why: "When thunder roars, go indoors. Tents and picnic shelters don't protect you." },
      { q: "How long should you wait after the last thunder to go back outside?", options: ["5 minutes", "15 minutes", "30 minutes", "No need to wait"], answer: 2, why: "The National Weather Service says wait 30 minutes after the last thunder." },
      { q: "A tornado warning is issued. Where do you go?", options: ["Under a highway overpass", "A small interior room on the lowest floor", "Next to a big window to watch", "The parking lot"], answer: 1, why: "Go to the lowest floor, an interior room away from windows. Overpasses aren't safe." },
    ],
    sources: [S.heat, S.lightning, S.tornado],
  },
  {
    id: "crisis", title: "Overdose and mental health crisis", minutes: 6, group: "Safety", core: true,
    summary: "Recognize an overdose, use naloxone, calm a tense moment and know when to call 988 or 911.",
    lessons: [
      { heading: "Signs of an opioid overdose", points: [
        "They can't be woken up, or won't respond.",
        "Slow, shallow or no breathing, or choking, gurgling or snoring sounds.",
        "Blue or gray lips and fingernails, and tiny pupils.",
      ] },
      { heading: "What to do", points: [
        "Call 911. Give naloxone (Narcan) if you have it. It's a nasal spray and it can't hurt someone who isn't overdosing.",
        "Try to keep them awake and breathing. Lay them on their side so they don't choke.",
        "Stay with them until help arrives. Naloxone can wear off, so they still need care.",
        "Most states have laws that protect people who call for help during an overdose.",
      ] },
      { heading: "Someone is in emotional crisis", points: [
        "Stay calm, speak slowly and give them space. Listen more than you talk.",
        "Ask directly if they're thinking about hurting themselves. Asking doesn't put the idea in their head.",
        "988 is the Suicide and Crisis Lifeline. Call or text 988, any time, free and confidential. You can call for someone else too.",
        "If someone is in immediate danger, call 911.",
      ] },
      { heading: "When things get tense", points: [
        "Your safety comes first. Don't argue, don't block the exit and don't touch someone who is upset.",
        "Use their name, lower your voice and offer simple choices.",
        "Get your site lead. If anyone is threatened with harm, step away and call 911.",
      ] },
    ],
    quiz: [
      { q: "Someone won't wake up and is making gurgling sounds. You have naloxone. What do you do?", options: ["Wait to see if they wake up", "Call 911 and give naloxone", "Give them coffee", "Put them in a cold shower"], answer: 1, why: "Call 911 and give naloxone. Then keep them on their side and stay with them." },
      { q: "Can naloxone hurt someone who isn't overdosing on opioids?", options: ["Yes, it's dangerous", "No, it's safe to give if you think it's an overdose", "Only for children", "Only if given twice"], answer: 1, why: "Naloxone only reverses opioids, so it's safe to give when you suspect an overdose." },
      { q: "What is 988?", options: ["Poison control", "The Suicide and Crisis Lifeline, by call or text", "A food bank hotline", "The non-emergency police line"], answer: 1, why: "988 connects people to free, confidential crisis support, 24 hours a day." },
      { q: "A guest is yelling and upset. What's the best first move?", options: ["Yell back so they hear you", "Stand in the doorway so they can't leave", "Stay calm, give space and get your site lead", "Grab their arm to calm them"], answer: 2, why: "Keep your voice low, give space and get help. Never block an exit or touch someone who is upset." },
    ],
    sources: [S.overdose, S.lifeline],
  },
  {
    id: "food-safety", title: "Food safety for volunteers", minutes: 5, group: "Serving",
    summary: "Clean hands, safe temperatures and allergy care at pantries and meal services.",
    lessons: [
      { heading: "Clean", points: [
        "Wash your hands with soap and water for at least 20 seconds, including the backs, between fingers and under nails.",
        "Wash after using the restroom, touching your face or phone, and handling trash or raw meat.",
        "Gloves don't replace handwashing. Change them when they tear or when you switch tasks.",
        "If you're sick, stay home.",
      ] },
      { heading: "Temperature", points: [
        "The danger zone is 40°F to 140°F. Germs grow fastest there.",
        "Keep cold food at 40°F or below and get perishables into a fridge within 2 hours, or within 1 hour if it's above 90°F outside.",
        "Keep hot food hot. Use a food thermometer when you can.",
      ] },
      { heading: "Allergies and labels", points: [
        "Never guess about ingredients. Keep labels with the food.",
        "Use separate utensils for allergy-friendly food.",
        "If someone asks about an ingredient and you don't know, say so and find out.",
      ] },
      { heading: "Donated food", points: [
        "Check dates, cans (no deep dents, bulges or leaks) and packaging.",
        "When in doubt, ask your site lead before giving it out.",
      ] },
    ],
    quiz: [
      { q: "How long should you scrub your hands with soap?", options: ["5 seconds", "At least 20 seconds", "Gloves are enough", "1 minute every time"], answer: 1, why: "FoodSafety.gov says at least 20 seconds." },
      { q: "What is the food danger zone?", options: ["0°F to 32°F", "40°F to 140°F", "140°F to 200°F", "Anything above 100°F"], answer: 1, why: "Bacteria multiply fastest between 40°F and 140°F." },
      { q: "It's 95°F at an outdoor meal service. How soon must perishable food be refrigerated?", options: ["Within 4 hours", "Within 2 hours", "Within 1 hour", "By the end of the day"], answer: 2, why: "Above 90°F, refrigerate perishables within 1 hour." },
      { q: "Someone asks if a dish has peanuts and you're not sure. You:", options: ["Say probably not", "Say you don't know and find out", "Tell them to pick something else without checking", "Guess from how it looks"], answer: 1, why: "Never guess about allergens. Check labels or ask the site lead." },
    ],
    sources: [S.food],
  },
  {
    id: "dignity", title: "Serving with dignity", minutes: 5, group: "Serving",
    summary: "How to make every guest feel welcome, respected and safe.",
    lessons: [
      { heading: "Everyone has a story", points: [
        "People come to a food line for many reasons: a layoff, a medical bill, a fixed income, a car repair. Most never expected to be there.",
        "Don't ask why someone needs help. It's not your job to decide who deserves food.",
        "Try Before the Line in the Learn section to see what the month before the line can look like.",
      ] },
      { heading: "Words matter", points: [
        "Say guests or neighbors, not clients or the needy.",
        "Say people experiencing homelessness, not the homeless.",
        "Use people's names when they offer them. Make eye contact and smile.",
      ] },
      { heading: "Choice and privacy", points: [
        "Let people choose their own food when you can. Choice is respect.",
        "Keep personal information private. Don't talk about guests outside the event.",
        "Never take photos of guests without asking, and never post a photo of someone receiving food without their clear permission. Photograph the volunteers and the food instead.",
      ] },
      { heading: "Kids and families", points: [
        "Speak to kids kindly and directly. Never comment on what a family takes.",
        "Have kid-friendly items within reach when you can.",
      ] },
    ],
    quiz: [
      { q: "A guest takes more cans than you expected. What do you do?", options: ["Ask why they need so much", "Nothing. It's not your role to judge what they need", "Tell other volunteers", "Take some back"], answer: 1, why: "Every family's situation is different. Follow the site's guidelines and don't judge." },
      { q: "Which is the more respectful phrase?", options: ["The homeless", "People experiencing homelessness", "Bums", "Those people"], answer: 1, why: "Person-first language puts the person before their situation." },
      { q: "You want a photo for social media. What's okay?", options: ["A photo of a family receiving food, without asking", "A photo of volunteers and the food, or a guest who clearly agreed", "A photo of the line from behind", "Any photo if faces are blurry"], answer: 1, why: "Never photograph guests without their clear permission." },
      { q: "Should you ask guests why they need help?", options: ["Yes, always", "No, it's not your job to decide who deserves food", "Only if they look fine", "Only on busy days"], answer: 1, why: "Asking makes people feel judged. Many almost didn't come at all." },
    ],
    sources: [],
  },
  {
    id: "kids", title: "Working with kids and teens", minutes: 5, group: "Serving",
    summary: "Keep young people safe at reading visits, camps and events.",
    lessons: [
      { heading: "The two-adult rule", points: [
        "Never be alone one-on-one with a child. Stay where other adults can see you.",
        "Don't give kids rides, and don't connect with them on personal social media or by private text.",
        "Kids use the restroom with a parent, teacher or another adult who's been cleared by the site.",
      ] },
      { heading: "Photos", points: [
        "Only take photos of kids if the school or program has permission from their parents.",
        "Never post a child's full name, school or location.",
      ] },
      { heading: "If you're worried about a child", points: [
        "Tell your site lead or the teacher right away.",
        "In Texas, every adult who suspects a child is being abused or neglected must report it. You don't need proof.",
        "Report to the Texas Abuse Hotline at 1-800-252-5400 or txabusehotline.org. If a child is in immediate danger, call 911 first.",
        "Outside Texas, ask your site lead about your state's hotline.",
      ] },
    ],
    quiz: [
      { q: "A child asks you to take them to the restroom. What do you do?", options: ["Take them yourself", "Get their teacher, parent or another cleared adult", "Tell them to go alone", "Ignore it"], answer: 1, why: "Never be alone one-on-one with a child." },
      { q: "In Texas, who has to report suspected child abuse?", options: ["Only teachers", "Only police", "Every adult", "Only family members"], answer: 2, why: "Texas law requires any person who suspects abuse or neglect to report it." },
      { q: "What do you need before reporting suspected abuse?", options: ["Proof", "Permission from the parent", "Nothing. A reasonable concern is enough", "A police report"], answer: 2, why: "You don't need proof. Report your concern and let trained staff investigate." },
      { q: "Can you post a photo of a student with their name and school?", options: ["Yes, if they smile", "No, never post their full name or school", "Only on your personal page", "Only if they ask"], answer: 1, why: "Protect kids' privacy. Only post photos with permission, and never names or schools." },
    ],
    sources: [S.childTx],
  },
  {
    id: "site", title: "Site safety and lifting", minutes: 4, group: "Serving",
    summary: "Avoid the most common volunteer injuries: lifting, slips and cuts.",
    lessons: [
      { heading: "Lift the right way", points: [
        "Bend your knees, keep your back straight and hold the load close to your body.",
        "Don't twist while you carry. Turn with your feet.",
        "Anything heavy or awkward is a two-person lift. Use carts and dollies.",
      ] },
      { heading: "Dress for the job", points: [
        "Wear closed-toe shoes at every food event and warehouse shift.",
        "Tie back long hair and skip dangling jewelry around equipment.",
      ] },
      { heading: "Report everything", points: [
        "Tell your site lead about any injury, even a small cut, and any spill you can't clean right away.",
        "Know where the first aid kit, the exits and the AED are.",
        "Box cutters: cut away from your body and put the blade away every time.",
      ] },
    ],
    quiz: [
      { q: "A box of canned food is heavier than you expected. What do you do?", options: ["Lift it fast", "Get a second person or a cart", "Twist to set it down quickly", "Drag it with your back bent"], answer: 1, why: "Heavy or awkward loads are a two-person lift, or use a cart." },
      { q: "What shoes should you wear at a food event?", options: ["Flip-flops", "Closed-toe shoes", "Sandals with socks", "Whatever is comfortable"], answer: 1, why: "Closed-toe shoes protect against dropped cans and pallets." },
      { q: "You get a small cut while opening boxes. You:", options: ["Keep working", "Tell your site lead and clean and cover it", "Wipe it on your shirt", "Leave without saying anything"], answer: 1, why: "Report every injury. Then wash, cover and change gloves." },
    ],
    sources: [],
  },
];

export const moduleById = (id) => MODULES.find((m) => m.id === id);
export const PASS = 0.8;
