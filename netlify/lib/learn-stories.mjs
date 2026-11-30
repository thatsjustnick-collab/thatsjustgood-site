// Before the Line: six stories of what brings someone to a food line.
// Dollar amounts are realistic examples for North Texas, not one real person's numbers.
// Food is counted in days of meals at home. Every fact in "why" is sourced.

const SRC = {
  mmg: { title: "Feeding America, Map the Meal Gap 2026", url: "https://www.feedingamerica.org/about-us/press-room/Map-the-Meal-Gap-2026" },
  snap: { title: "USDA, SNAP benefit amounts and income limits", url: "https://www.fna.usda.gov/snap/allotment/cola" },
  law: { title: "Kiplinger, SNAP work rules under the 2025 law", url: "https://www.kiplinger.com/taxes/veterans-could-lose-food-benefits-under-trumps-tax-law" },
  students: { title: "USDA, SNAP rules for college students", url: "https://www.fna.usda.gov/snap/students" },
};
const FACT = {
  people: { text: "In 2024, 47.9 million people in the U.S. lived in households facing food insecurity, including about 14 million children.", source: SRC.mmg },
  tooMuch: { text: "About 25 million of them, nearly half, earned too much to qualify for federal nutrition help.", source: SRC.mmg },
  rural: { text: "More than 8 in 10 counties with the highest rates of food insecurity are rural or in the South.", source: SRC.mmg },
  snapMax: { text: "The most SNAP gives one person is $306 a month. That's about $10 a day for food.", source: SRC.snap },
  cliff: { text: "Under the federal limit, a family of three loses SNAP once they earn more than $2,960 a month before taxes. Some states set higher limits.", source: SRC.snap },
  law: { text: "Since the 2025 federal law, adults 18 to 64 must work, train or volunteer 80 hours a month to keep SNAP, and veterans and people experiencing homelessness no longer get an automatic exemption.", source: SRC.law },
  students: { text: "College students enrolled at least half time generally can't get SNAP unless they meet an exemption, like working at least 20 hours a week at a paid job.", source: SRC.students },
};
const ACT = {
  pantry: { label: "Volunteer at a food pantry or meal service", path: "/log" },
  call211: { label: "Share 211. It connects people to food, rent and utility help anywhere in the U.S.", url: "https://www.211.org" },
  foodbank: { label: "Find a food bank near you", url: "https://www.feedingamerica.org/find-your-local-foodbank" },
  meals: { label: "Volunteer with Meals on Wheels", url: "https://www.mealsonwheelsamerica.org/find-meals" },
};

export const STORIES = [
  {
    id: "marcus", name: "Marcus", title: "The veteran", cause: "Veterans",
    who: "Marcus is 44 and served 8 years in the Army. A back injury from his service makes long shifts hard. He works part time at a warehouse while his VA disability claim is reviewed. He lives alone in a one-bedroom apartment.",
    goal: "Get to the end of the month with food in the kitchen.",
    food_cost: 8,
    start: { money: 1180, food: 4, stress: 3 },
    weeks: [
      { income: [{ label: "SNAP card reloads", food: 5 }], scenes: [
        { id: "rent", text: "Rent is due: $1,050. That leaves $130 for everything else until Friday's paycheck.", choices: [
          { id: "pay", label: "Pay rent in full", money: -1050, stress: 1, result: "The rent is paid. Now $130 has to last until Friday." },
          { id: "late", label: "Ask the office for two more weeks", money: 0, stress: 2, set: "late_rent", result: "They agree, with a $75 late fee. You'll owe $1,125 in two weeks." },
        ] },
        { id: "groceries", text: "You're low on food. The store is 10 minutes away.", choices: [
          { id: "full", label: "A full grocery trip ($80)", money: -80, food: 7, result: "Chicken, rice, eggs, frozen vegetables. A real week of meals." },
          { id: "cheap", label: "Cheap staples ($35)", money: -35, food: 5, result: "Pasta, bread, peanut butter and canned soup. It fills you up." },
          { id: "skip", label: "Make what's in the pantry last", money: 0, stress: 1, result: "You stretch it. Two meals a day instead of three." },
        ] },
      ] },
      { income: [{ label: "Paycheck (25 hours)", money: 340 }, { label: "Gas, phone and car insurance", money: -175 }, { label: "Electric and internet", money: -140 }], scenes: [
        { id: "hours", text: "Your back flares up. Your supervisor offers to cut you to 15 hours a week for a while, or you can keep your full shifts.", choices: [
          { id: "cut", label: "Take the lighter schedule", money: -135, stress: 1, set: "under80", result: "Your back gets a break, but this check is $135 smaller. And 15 hours a week puts you under 80 hours a month." },
          { id: "push", label: "Push through full shifts", money: 0, stress: 2, set: "injury", result: "You keep the full paycheck. By Friday you can barely bend down." },
        ] },
        { id: "pantry", text: "A church near you runs a food pantry Saturday mornings.", choices: [
          { id: "go", label: "Go to the pantry", food: 6, stress: -1, result: "A volunteer greets you by name the second time you come. You leave with groceries and a little less weight on your shoulders." },
          { id: "no", label: "Stay home", stress: 1, result: "You figure someone else needs it more than you. Most people in line thought the same thing the first time." },
        ] },
      ] },
      { income: [{ label: "Paycheck", money: 340 }, { label: "Gas, phone and car insurance", money: -175 }], scenes: [
        { id: "late_due", if: "late_rent", text: "The two weeks are up. You owe $1,125.", choices: [
          { id: "pay", label: "Pay it", money: -1125, stress: 1, result: "It's paid, with the late fee." },
          { id: "loan", label: "Take a payday loan to cover it ($500, repay $575)", money: 500, owe: 575, stress: 2, set: "loan", result: "You get $500 today. In two weeks you owe $575." },
        ] },
        { id: "snap_rule", if: "under80", text: "A letter arrives: to keep SNAP, you need 80 hours a month of work, training or volunteering. You're short.", choices: [
          { id: "volunteer", label: "Volunteer at the VFW pantry to make up the hours", stress: 1, result: "You make up the hours, and you get to help other veterans. You keep your SNAP." },
          { id: "lose", label: "You can't make up the hours this month", stress: 2, set: "no_snap", result: "After three months short, your SNAP will stop. That's $10 a day of food gone." },
        ] },
        { id: "er", if: "injury", text: "Your back gives out at work. Urgent care says you need rest and a prescription.", choices: [
          { id: "pay", label: "Pay the $150 visit and medicine", money: -150, stress: 1, result: "You get the care, and lose two days of pay resting." },
          { id: "bill", label: "Ask them to bill you later", owe: 150, stress: 2, result: "The bill will come. You'll deal with it later." },
        ] },
        { id: "car", text: "Your car battery dies in the parking lot.", choices: [
          { id: "buy", label: "Buy a new battery ($160)", money: -160, result: "You're back on the road." },
          { id: "bus", label: "Take two buses to work (90 minutes each way)", stress: 2, result: "You get there, but there's no time left to cook." },
        ] },
      ] },
      { income: [{ label: "Paycheck", money: 340 }, { label: "SNAP card reloads", food: 5 }, { label: "Gas, phone and car insurance", money: -175 }, { label: "Credit card minimum", money: -100 }], scenes: [
        { id: "va", text: "The VA calls. Your claim needs more evidence and could take a few more months.", choices: [
          { id: "vso", label: "Get free help from a Veterans Service Officer", stress: -1, result: "A service officer helps you gather records. It doesn't speed things up overnight, but you're not alone in it." },
          { id: "alone", label: "Handle it yourself", stress: 1, result: "You spend your day off on hold." },
        ] },
        { id: "last", text: "It's the last week of the month. The fridge is nearly empty.", choices: [
          { id: "mobile", label: "Go to the mobile pantry in the church parking lot", food: 6, result: "Fresh produce, milk and a box of staples. Volunteers load it into your trunk." },
          { id: "ramen", label: "Buy the cheapest food you can ($15)", money: -15, food: 4, stress: 1, result: "Ramen and bread. You're full, but not fed." },
        ] },
      ] },
    ],
    endings: {
      made_it: "Marcus made it to the end of the month, with help from a pantry and a lot of careful math.",
      close: "Marcus made it, barely. One more surprise would have broken the month.",
      hard: "Marcus went hungry this month. He served his country, works when his body lets him, and still came up short.",
    },
    why: [FACT.law, FACT.snapMax, FACT.people],
    reflect: "Marcus almost didn't go to the pantry. What would make someone like him feel welcome in your line?",
    actions: [ACT.pantry, ACT.call211, ACT.foodbank],
  },
  {
    id: "ruth", name: "Ruth", title: "The grandmother", cause: "Seniors",
    who: "Ruth is 76. Her husband passed away two years ago, and their savings went to his care. She lives on $1,350 a month from Social Security in a senior apartment. She doesn't drive anymore.",
    goal: "Keep food in the kitchen and medicine in the cabinet.",
    food_cost: 7,
    start: { money: 1350, food: 5, stress: 4 },
    weeks: [
      { income: [], scenes: [
        { id: "bills", text: "The first of the month. Rent is $780 and the electric bill is $95.", choices: [
          { id: "pay", label: "Pay both", money: -875, result: "Paid, like always. What's left has to last the month." },
        ] },
        { id: "meds", text: "Your heart and blood pressure prescriptions cost $140 this month with your Medicare plan.", choices: [
          { id: "all", label: "Fill both prescriptions ($140)", money: -140, result: "You'll take them as the doctor said." },
          { id: "half", label: "Fill one and split the other pills to make them last ($70)", money: -70, stress: 2, set: "skipped_meds", result: "You save $70. You tell yourself it's fine." },
        ] },
      ] },
      { income: [{ label: "Phone and cable", money: -60 }], scenes: [
        { id: "ride", text: "The grocery store is 3 miles away. The senior van runs Tuesdays, but the next open seat is next week.", choices: [
          { id: "rideshare", label: "Pay for a rideshare there and back ($28)", money: -28, set: "shopped", result: "You get to the store." },
          { id: "dollar", label: "Walk to the dollar store down the street", stress: 1, food: 3, money: -20, result: "Canned soup, crackers and peanut butter. Nothing fresh." },
          { id: "wait", label: "Wait for the van", stress: 1, result: "You make what's in the cabinet last." },
        ] },
        { id: "shop", if: "shopped", text: "At the store, prices are higher than last year. You have a list.", choices: [
          { id: "list", label: "Buy everything on the list ($90)", money: -90, food: 9, result: "Fruit, yogurt, chicken, bread. A good two weeks." },
          { id: "basics", label: "Only the basics ($45)", money: -45, food: 6, result: "You put the fresh fruit back." },
        ] },
      ] },
      { income: [], scenes: [
        { id: "mow", text: "A neighbor mentions Meals on Wheels brings a hot meal and a friendly visit on weekdays.", choices: [
          { id: "signup", label: "Call and sign up", food: 5, stress: -2, result: "A volunteer named Denise brings lunch every weekday. Some days she's the only person you talk to." },
          { id: "pride", label: "You don't want to be a burden", stress: 1, result: "You've always taken care of yourself. It's hard to ask." },
        ] },
        { id: "dizzy", if: "skipped_meds", text: "You feel dizzy getting out of bed. Your blood pressure is high.", choices: [
          { id: "doctor", label: "See the doctor and refill the full prescription ($110)", money: -110, stress: 1, result: "The doctor is kind but firm: no more splitting pills." },
          { id: "ignore", label: "Lie down and hope it passes", stress: 2, result: "It passes this time." },
        ] },
      ] },
      { income: [], scenes: [
        { id: "grandkid", text: "Your grandson's birthday is Saturday. You always send $20.", choices: [
          { id: "send", label: "Send the $20", money: -20, stress: -1, result: "He calls to say thank you. It's the best part of your week." },
          { id: "card", label: "Send a card without money", stress: 1, result: "He won't mind. You mind." },
        ] },
        { id: "pantry", text: "Your church's food pantry delivers to seniors who can't get there.", choices: [
          { id: "yes", label: "Ask for a delivery", food: 6, result: "Two volunteers bring a box and stay to chat. One fixes your squeaky door." },
          { id: "no", label: "Leave it for families with kids", stress: 1, result: "You make do. You always have." },
        ] },
      ] },
    ],
    endings: {
      made_it: "Ruth made it through the month, with help from neighbors and volunteers who showed up.",
      close: "Ruth made it, but she gave up something she needed to do it: food, medicine or her own peace of mind.",
      hard: "Ruth went hungry this month on a fixed income she can't grow. Many seniors face the same choice between food and medicine.",
    },
    why: [FACT.snapMax, FACT.people, FACT.tooMuch],
    reflect: "Ruth didn't want to be a burden. How could your group reach seniors who won't ask for help?",
    actions: [ACT.meals, ACT.pantry, ACT.call211],
  },
  {
    id: "dana", name: "Dana", title: "The working mom", cause: "Working families",
    who: "Dana is 33 with two kids, Maya (7) and Leo (11). She's a full-time cashier making $16 an hour. Her kids get breakfast and lunch at school. After rent, childcare and her car, the math is tight.",
    goal: "Keep three people fed for the whole month.",
    food_per_week: 10,
    food_cost: 11,
    start: { money: 1350, food: 8, stress: 3 },
    weeks: [
      { income: [{ label: "SNAP card reloads", food: 8 }], scenes: [
        { id: "rent", text: "Rent is $1,250 for a two-bedroom apartment near the kids' school.", choices: [
          { id: "pay", label: "Pay rent", money: -1250, stress: 1, result: "Paid. Not much left until payday." },
        ] },
        { id: "shoes", text: "Leo's shoes have a hole in them. He hasn't complained, but you saw it.", choices: [
          { id: "buy", label: "Buy new shoes ($45)", money: -45, result: "He tries not to smile too big." },
          { id: "wait", label: "Wait until next month", stress: 2, result: "You tell him next month. He says it's fine." },
        ] },
      ] },
      { income: [{ label: "Paycheck after taxes and health insurance", money: 560 }, { label: "Car payment", money: -340 }, { label: "After-school care", money: -120 }, { label: "Gas", money: -50 }], scenes: [
        { id: "raise", text: "Good news: your manager offers you a raise to $17.25 an hour. But it puts you just over the SNAP income limit for a family of three. You'd lose about $280 a month in food benefits for about $200 more in pay.", choices: [
          { id: "take", label: "Take the raise", stress: 2, set: "cliff", result: "You're proud of it. But next month, there's less food in the house than before." },
          { id: "ask", label: "Ask to wait until you get more hours too", stress: 1, result: "Your manager looks confused. You feel embarrassed turning down a raise." },
        ] },
        { id: "groceries", text: "Weekend groceries for three.", choices: [
          { id: "full", label: "A full trip ($110)", money: -110, food: 10, result: "Enough for dinners and weekend meals." },
          { id: "cheap", label: "Stretch it ($60)", money: -60, food: 7, result: "Lots of rice and beans. The kids don't complain." },
        ] },
      ] },
      { income: [{ label: "Paycheck after taxes and health insurance", money: 560 }, { label: "Electric and water", money: -180 }, { label: "After-school care", money: -120 }, { label: "Car insurance", money: -160 }, { label: "Gas", money: -50 }], scenes: [
        { id: "cliff_hits", if: "cliff", text: "Your SNAP case is updated. Your paychecks are about $50 a week bigger, and your food benefits stop next month.", choices: [
          { id: "ok", label: "Do the math", money: 50, stress: 1, result: "About $200 more a month in pay. About $280 less a month in food. The raise leaves your family behind." },
        ] },
        { id: "break", text: "Thanksgiving week: no school, so no school breakfast or lunch for five days.", choices: [
          { id: "buy", label: "Buy extra food for the week ($70)", money: -70, food: 4, result: "You cover the extra meals." },
          { id: "pantry", label: "Go to the school's holiday food drive pickup", food: 6, stress: -1, result: "The volunteers have a box ready with a turkey. Maya picks out a pie." },
          { id: "skip", label: "You'll eat less so they can eat more", food: 2, stress: 2, result: "You eat what's left on their plates." },
        ] },
        { id: "car", text: "The check engine light comes on. The mechanic says $380.", choices: [
          { id: "fix", label: "Fix it now", money: -380, stress: 1, result: "Fixed. Now you're counting dollars until payday." },
          { id: "loan", label: "Take a payday loan ($400, repay $460)", money: 400, owe: 460, stress: 2, result: "You get the money today. The fee is steep." },
          { id: "drive", label: "Keep driving and hope", stress: 2, set: "breakdown", result: "It runs. For now." },
        ] },
      ] },
      { income: [{ label: "Paycheck after taxes and health insurance", money: 560 }, { label: "After-school care", money: -120 }, { label: "Phone", money: -90 }, { label: "Gas", money: -50 }, { label: "Credit card minimum", money: -75 }], scenes: [
        { id: "breakdown", if: "breakdown", text: "The car breaks down on the way to work. Now it's $600 and a tow.", choices: [
          { id: "fix", label: "Pay to fix it", money: -600, stress: 2, result: "You fix it. Groceries will be thin." },
          { id: "bill", label: "Put it on a payment plan", owe: 650, stress: 2, result: "The shop agrees. It'll take months to pay off." },
        ] },
        { id: "end", text: "The last week of the month.", choices: [
          { id: "pantry", label: "Visit a food pantry", food: 8, stress: -1, result: "You worried people would judge you. Nobody did." },
          { id: "cheap", label: "Buy the cheapest food you can ($40)", money: -40, food: 6, result: "Boxed mac and cheese and hot dogs. It gets you to payday." },
        ] },
      ] },
    ],
    endings: {
      made_it: "Dana made it. She works full time, and the month still came down to a food pantry and a lot of mac and cheese.",
      close: "Dana got through the month, but only by borrowing, cutting corners and carrying the stress home to her kids.",
      hard: "Dana's family went hungry this month. She works full time. A raise and a car repair were enough to break the budget.",
    },
    why: [FACT.people, FACT.tooMuch, FACT.cliff],
    reflect: "Dana works full time and still needed help. What do you think people in your community assume about who uses a food pantry?",
    actions: [ACT.pantry, ACT.foodbank, ACT.call211],
  },
  {
    id: "james", name: "James", title: "Without a home", cause: "Homelessness",
    who: "James is 56. He worked construction for 30 years. When his hours dried up, he fell behind on rent and was evicted. He's been sleeping in his truck for two months and picks up day-labor jobs when he can.",
    goal: "Eat every day and keep looking for steady work.",
    food_cost: 9,
    start: { money: 85, food: 1, stress: 6 },
    weeks: [
      { income: [{ label: "Two days of day labor", money: 220 }, { label: "Gas for the truck", money: -35 }, { label: "Laundromat and showers", money: -15 }], scenes: [
        { id: "kitchen", text: "You have no kitchen. Food that needs cooking or a fridge doesn't work.", choices: [
          { id: "ready", label: "Buy ready-to-eat food for the week ($70)", money: -70, food: 5, result: "Bread, peanut butter, tuna packets, fruit cups. It's more expensive this way." },
          { id: "soup", label: "Eat at the soup kitchen downtown", food: 5, stress: -1, result: "Hot food, served by volunteers who look you in the eye. One remembers your name." },
        ] },
        { id: "id", text: "Your wallet was stolen while you slept. Without an ID, you can't get hired at most jobs.", choices: [
          { id: "replace", label: "Pay $33 and wait in line to replace it", money: -33, stress: 1, set: "has_id", result: "It takes all morning, and you miss a day of work. But you'll have an ID in a couple of weeks." },
          { id: "later", label: "Deal with it later", stress: 2, result: "You can still do day labor for cash. Steady jobs will have to wait." },
        ] },
      ] },
      { income: [{ label: "One day of day labor", money: 110 }, { label: "Truck insurance", money: -95 }], scenes: [
        { id: "tow", text: "Your truck gets towed from a parking lot overnight. Getting it back costs $250.", choices: [
          { id: "pay", label: "Get it back ($250)", money: -250, stress: 1, result: "You get your truck, your home, back." },
          { id: "shelter", label: "Go to a shelter instead", stress: 2, set: "shelter", result: "You get a cot. You also lose most of what was in the truck." },
        ] },
        { id: "curfew", if: "shelter", text: "The shelter's check-in is at 6 p.m. The best day-labor jobs run until 7.", choices: [
          { id: "work", label: "Take the job and lose your bed", money: 110, stress: 2, result: "You earn the money and sleep outside." },
          { id: "bed", label: "Keep the bed and skip the long job", stress: 1, result: "A safe night's sleep, and no pay." },
        ] },
      ] },
      { income: [{ label: "Day labor", money: 110 }, { label: "Gas for the truck", money: -35 }, { label: "Laundromat and showers", money: -15 }], scenes: [
        { id: "snap", text: "An outreach worker helps you apply for SNAP. Under the new rules, you need 80 hours a month of work or volunteering to keep it.", choices: [
          { id: "apply", label: "Apply and track your hours", food: 4, stress: -1, result: "It's approved, and the outreach worker helps you log your day-labor hours. You keep the card." },
          { id: "skip", label: "You can't prove your hours this month", stress: 1, result: "Day labor is cash and hard to document. You don't apply." },
        ] },
        { id: "phone", text: "Your phone is your lifeline for job calls. The bill is due.", choices: [
          { id: "pay", label: "Pay the $40 phone bill", money: -40, result: "You don't miss the call about a job next week." },
          { id: "lapse", label: "Let it lapse", stress: 2, result: "A foreman tries to call you about a job. It goes nowhere." },
        ] },
      ] },
      { income: [{ label: "Day labor", money: 220 }, { label: "Gas for the truck", money: -35 }, { label: "Laundromat and showers", money: -15 }], scenes: [
        { id: "job", if: "has_id", text: "A construction company calls. They need someone steady, and you have your ID now.", choices: [
          { id: "take", label: "Take the job", stress: -2, result: "Steady work starts next Monday. It's the first step back." },
        ] },
        { id: "meal", text: "The last week of the month.", choices: [
          { id: "line", label: "Eat at the meal service at the church", food: 7, result: "Volunteers serve breakfast every morning. You start to feel like a person again." },
          { id: "buy", label: "Buy food from the gas station ($45)", money: -45, food: 4, result: "Hot dogs and chips. It costs more and fills you less." },
        ] },
      ] },
    ],
    endings: {
      made_it: "James ate every day this month, thanks to meal services and volunteers who treated him with respect.",
      close: "James got through the month, but every small setback cost him a meal, a night's sleep or a job.",
      hard: "James went hungry this month. Without a home, an ID or a kitchen, the most basic things cost more and take longer.",
    },
    why: [FACT.law, FACT.snapMax, FACT.people],
    reflect: "James said volunteers who remembered his name made him feel like a person again. What small things can you do in a meal line?",
    actions: [ACT.pantry, ACT.call211, ACT.foodbank],
  },
  {
    id: "ana", name: "Ana", title: "The college student", cause: "Students",
    who: "Ana is 19, the first in her family to go to college. She takes 15 credit hours and works 20 hours a week at a campus coffee shop for $12 an hour. Her parents can't help with money.",
    goal: "Eat well enough to keep up in class.",
    food_cost: 7,
    start: { money: 420, food: 3, stress: 5 },
    weeks: [
      { income: [{ label: "Paycheck", money: 210 }], scenes: [
        { id: "rent", text: "Your share of the apartment is $520, due this week.", choices: [
          { id: "pay", label: "Pay it", money: -520, stress: 1, result: "Paid. Not much left for the next two weeks." },
        ] },
        { id: "book", text: "Your chemistry professor requires an online homework code: $95.", choices: [
          { id: "buy", label: "Buy the code", money: -95, stress: 1, result: "You can do the homework. Your bank account is almost empty." },
          { id: "skip", label: "Skip it and hope the grade holds", stress: 2, set: "grade", result: "Homework is 20% of the grade." },
        ] },
      ] },
      { income: [{ label: "Paycheck", money: 210 }, { label: "Phone", money: -45 }], scenes: [
        { id: "pantry", text: "Your campus has a food pantry in the student center. You've walked past it a dozen times.", choices: [
          { id: "go", label: "Go in", food: 6, stress: -1, result: "A student volunteer shows you around. Nobody asks why you're there." },
          { id: "no", label: "Keep walking", stress: 1, result: "You don't want anyone you know to see you." },
        ] },
        { id: "groceries", text: "You need groceries.", choices: [
          { id: "store", label: "A real grocery trip ($50)", money: -50, food: 6, result: "Eggs, rice, frozen vegetables, peanut butter." },
          { id: "cheap", label: "Ramen and coffee ($15)", money: -15, food: 4, stress: 1, result: "It's cheap. It's also all you'll eat this week." },
        ] },
      ] },
      { income: [{ label: "Paycheck", money: 210 }, { label: "Utilities, your share", money: -60 }, { label: "Bus pass", money: -40 }], scenes: [
        { id: "hours", text: "The coffee shop cuts everyone to 15 hours during midterms. Students need 20 hours a week of work to qualify for SNAP.", choices: [
          { id: "second", label: "Pick up a second job on weekends", stress: 2, money: 60, result: "You keep your hours up, and your SNAP. You also lose your study time." },
          { id: "accept", label: "Accept fewer hours and focus on exams", money: -60, stress: 1, set: "lost_snap", result: "You'll study more, but you won't qualify for SNAP this semester." },
        ] },
        { id: "skip", text: "It's 2 p.m. and you haven't eaten. Your exam is at 3.", choices: [
          { id: "eat", label: "Buy a sandwich ($9)", money: -9, food: 1, result: "You can focus on the exam." },
          { id: "push", label: "Push through", stress: 2, result: "You read the same question three times." },
        ] },
      ] },
      { income: [{ label: "Paycheck", money: 180 }, { label: "Tuition payment plan", money: -250 }], scenes: [
        { id: "grade", if: "grade", text: "Your chemistry grade drops to a C. Your scholarship requires a 3.0 GPA.", choices: [
          { id: "tutor", label: "Go to free tutoring", stress: 1, result: "The tutor helps. It costs you time you don't have." },
        ] },
        { id: "end", text: "The last week of the month. You have a few dollars and an empty fridge.", choices: [
          { id: "pantry", label: "Go to the campus pantry", food: 7, stress: -1, result: "You go this time. The volunteer says she used it as a freshman." },
          { id: "friend", label: "Eat at a friend's place", food: 3, stress: 1, result: "They're kind about it. You hate needing to ask." },
        ] },
      ] },
    ],
    endings: {
      made_it: "Ana made it through the month and her exams. The campus pantry made the difference.",
      close: "Ana made it, but money stress cost her focus, sleep and maybe a grade.",
      hard: "Ana went hungry this month while working and going to school full time. She's doing everything she was told would lead to a better life.",
    },
    why: [FACT.students, FACT.people, FACT.tooMuch],
    reflect: "Ana walked past the pantry a dozen times before going in. How could a pantry make the first visit easier?",
    actions: [ACT.pantry, ACT.foodbank, ACT.call211],
  },
  {
    id: "hales", name: "The Hale family", title: "The rural family", cause: "Rural families",
    who: "Tom and Lisa Hale live in a small East Texas town with their three kids. Tom was laid off when the plant closed. Lisa works part time in the school cafeteria. The nearest full grocery store is 35 minutes away. The dollar store is closer.",
    goal: "Feed a family of five while Tom looks for work.",
    food_per_week: 14,
    food_cost: 9,
    start: { money: 1450, food: 10, stress: 5 },
    weeks: [
      { income: [{ label: "Lisa's paycheck", money: 380 }, { label: "Tom's unemployment check", money: 380 }], scenes: [
        { id: "house", text: "The house payment is $1,100 and the electric bill is $210 in the cold.", choices: [
          { id: "pay", label: "Pay both", money: -1310, stress: 1, result: "You keep the house warm and paid." },
          { id: "partial", label: "Pay the house, ask the electric company for a plan", money: -1100, stress: 1, set: "electric", result: "They agree to split it over three months." },
        ] },
        { id: "shop", text: "Groceries for five. The big store is a 70-mile round trip. Gas is about $25.", choices: [
          { id: "drive", label: "Drive to the big store ($25 gas + $160 food)", money: -185, food: 18, result: "A full cart, and better prices. It takes half the day." },
          { id: "dollar", label: "Shop at the dollar store ($120)", money: -120, food: 12, result: "Canned and boxed food. No fresh produce, and it costs more per meal." },
        ] },
      ] },
      { income: [{ label: "Tom's unemployment check", money: 380 }, { label: "Car payment", money: -420 }, { label: "Propane for heat", money: -180 }, { label: "Gas", money: -60 }], scenes: [
        { id: "job", text: "Tom gets an interview in a city 90 minutes away. It pays well, but the commute is long.", choices: [
          { id: "go", label: "Drive to the interview ($40 gas)", money: -40, stress: -1, set: "interview", result: "It goes well. They'll call next week." },
          { id: "skip", label: "Skip it, the commute is too far", stress: 1, result: "There's nothing closer. Not yet." },
        ] },
        { id: "mobile", text: "A mobile food pantry truck comes to the church parking lot once a month. It's today.", choices: [
          { id: "go", label: "Go, and bring the kids", food: 14, stress: -1, result: "Volunteers from the next county drive the truck in. The kids help carry boxes. There's fresh milk and apples." },
          { id: "proud", label: "Skip it. People in town will talk", stress: 1, result: "Everyone knows everyone here. That makes it harder." },
        ] },
      ] },
      { income: [{ label: "Lisa's paycheck", money: 380 }, { label: "Tom's unemployment check", money: 380 }, { label: "Health insurance after the layoff", money: -650 }, { label: "Phones", money: -110 }, { label: "Gas", money: -60 }], scenes: [
        { id: "elec", if: "electric", text: "The first electric payment plan installment is due.", choices: [
          { id: "pay", label: "Pay $70", money: -70, result: "One down, two to go." },
        ] },
        { id: "sick", text: "Your youngest has a high fever. The nearest urgent care is 40 minutes away.", choices: [
          { id: "go", label: "Drive her in ($60 visit + $20 gas)", money: -80, stress: 1, result: "It's an ear infection. She'll be fine." },
          { id: "wait", label: "Wait and see overnight", stress: 3, result: "Nobody sleeps. The fever breaks by morning." },
        ] },
        { id: "freezer", text: "A neighbor offers deer meat from hunting season, if you have room in the freezer.", choices: [
          { id: "yes", label: "Gratefully accept", food: 6, result: "Neighbors help neighbors here. You promise to return the favor." },
        ] },
      ] },
      { income: [{ label: "Tom's unemployment check", money: 380 }, { label: "Credit card minimums", money: -250 }, { label: "Water", money: -90 }, { label: "Gas", money: -60 }], scenes: [
        { id: "offer", if: "interview", text: "The company calls. Tom got the job. It starts in three weeks, and the first paycheck comes two weeks after that.", choices: [
          { id: "yes", label: "Say yes", stress: -2, result: "Relief. Five more weeks to get through." },
        ] },
        { id: "end", text: "The last week of the month. The kids are hungry after school.", choices: [
          { id: "backpack", label: "Sign up for the school's weekend backpack program", food: 6, result: "Every Friday, the kids bring home a backpack of food for the weekend. Lisa packs some of them herself." },
          { id: "stretch", label: "Stretch what you have", stress: 2, food: 0, result: "You and Tom eat less." },
        ] },
      ] },
    ],
    endings: {
      made_it: "The Hales made it through the month, with help from neighbors, a mobile pantry and the school.",
      close: "The Hales made it, but distance turned every errand, doctor visit and grocery trip into a hard choice.",
      hard: "The Hales went hungry this month. Out in the country, help is farther away and every mile costs money.",
    },
    why: [FACT.rural, FACT.people, FACT.tooMuch],
    reflect: "In a small town, the Hales worried people would talk. How can a pantry protect people's privacy?",
    actions: [ACT.pantry, ACT.foodbank, ACT.call211],
  },
];

export const storyById = (id) => STORIES.find((s) => s.id === id);
