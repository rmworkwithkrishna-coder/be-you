/* ============================================================
   DATA — quotes, food table, exercise table, plan templates
   Everything here is static reference data used by the engine.
   ============================================================ */
const DATA = (function () {

  /* ---------------- quotes ---------------- */
  const QUOTES = [
    ["The secret of getting ahead is getting started.", "Mark Twain"],
    ["We are what we repeatedly do. Excellence, then, is not an act but a habit.", "Will Durant"],
    ["Discipline is choosing between what you want now and what you want most.", "Abraham Lincoln"],
    ["It does not matter how slowly you go as long as you do not stop.", "Confucius"],
    ["The best time to plant a tree was 20 years ago. The second best time is now.", "Chinese Proverb"],
    ["You do not rise to the level of your goals. You fall to the level of your systems.", "James Clear"],
    ["Well begun is half done.", "Aristotle"],
    ["A year from now you may wish you had started today.", "Karen Lamb"],
    ["Small deeds done are better than great deeds planned.", "Peter Marshall"],
    ["Action is the foundational key to all success.", "Pablo Picasso"],
    ["Motivation gets you going, but discipline keeps you growing.", "John C. Maxwell"],
    ["Do something today that your future self will thank you for.", "Sean Patrick Flanery"],
    ["The journey of a thousand miles begins with one step.", "Lao Tzu"],
    ["Success is the sum of small efforts repeated day in and day out.", "Robert Collier"],
    ["What you get by achieving your goals is not as important as what you become.", "Zig Ziglar"],
    ["Either you run the day or the day runs you.", "Jim Rohn"],
    ["Simplicity is the ultimate sophistication.", "Leonardo da Vinci"],
    ["He who has a why to live can bear almost any how.", "Friedrich Nietzsche"],
    ["The mind is everything. What you think you become.", "Buddha"],
    ["Take care of your body. It is the only place you have to live.", "Jim Rohn"],
    ["An investment in knowledge pays the best interest.", "Benjamin Franklin"],
    ["Do not save what is left after spending; spend what is left after saving.", "Warren Buffett"],
    ["Beware of little expenses; a small leak will sink a great ship.", "Benjamin Franklin"],
    ["The future depends on what you do today.", "Mahatma Gandhi"],
    ["Fall seven times, stand up eight.", "Japanese Proverb"],
    ["Energy and persistence conquer all things.", "Benjamin Franklin"],
    ["Your calm mind is the ultimate weapon against your challenges.", "Bryant McGill"],
    ["It always seems impossible until it is done.", "Nelson Mandela"],
    ["Comparison is the thief of joy.", "Theodore Roosevelt"],
    ["Quality is not an act, it is a habit.", "Aristotle"],
    ["Slow is smooth, smooth is fast.", "Proverb"],
    ["If you are tired, learn to rest, not to quit.", "Banksy"],
    ["Nothing will work unless you do.", "Maya Angelou"],
    ["The obstacle is the way.", "Marcus Aurelius"],
    ["You have power over your mind, not outside events. Realise this and you will find strength.", "Marcus Aurelius"],
    ["Waste no more time arguing what a good person should be. Be one.", "Marcus Aurelius"],
    ["First say to yourself what you would be, then do what you have to do.", "Epictetus"],
    ["No one is free who has not obtained the empire of himself.", "Pythagoras"],
    ["Perfection is not attainable, but chasing it lets us catch excellence.", "Vince Lombardi"],
    ["Courage is one step ahead of fear.", "Coleman Young"],
    ["The only way to do great work is to love what you do.", "Steve Jobs"],
    ["The way to get started is to quit talking and begin doing.", "Walt Disney"],
    ["Everything you have ever wanted is on the other side of fear.", "George Addair"],
    ["Do not wait for opportunity. Create it.", "George Bernard Shaw"],
    ["Consistency is what transforms average into excellence.", "Tony Robbins"],
    ["The difference between who you are and who you want to be is what you do.", "Bill Phillips"],
    ["Health is the crown on the well person's head that only the ill person can see.", "Proverb"],
    ["The first wealth is health.", "Ralph Waldo Emerson"],
    ["Money is a terrible master but an excellent servant.", "P.T. Barnum"],
    ["A budget is telling your money where to go instead of wondering where it went.", "Dave Ramsey"],
    ["Rich people plan for three generations. Poor people plan for Saturday night.", "Gloria Steinem"],
    ["The habit of saving is itself an education.", "T.T. Munger"],
    ["Time is more valuable than money. You can get more money, but not more time.", "Jim Rohn"],
    ["Lost time is never found again.", "Benjamin Franklin"],
    ["Until we can manage time, we can manage nothing else.", "Peter Drucker"],
    ["What gets measured gets managed.", "Peter Drucker"],
    ["Focus on being productive instead of busy.", "Tim Ferriss"],
    ["Where focus goes, energy flows.", "Tony Robbins"],
    ["Amateurs sit and wait for inspiration. The rest of us just get up and go to work.", "Stephen King"],
    ["Start where you are. Use what you have. Do what you can.", "Arthur Ashe"],
    ["Believe you can and you are halfway there.", "Theodore Roosevelt"],
    ["A goal without a plan is just a wish.", "Antoine de Saint-Exupéry"],
    ["Set your goals high and do not stop till you get there.", "Bo Jackson"],
    ["Dreams do not work unless you do.", "John C. Maxwell"],
    ["If the plan does not work, change the plan but never the goal.", "Unknown"],
    ["Someone is sitting in the shade today because someone planted a tree long ago.", "Warren Buffett"],
    ["The best revenge is massive success.", "Frank Sinatra"],
    ["You miss 100% of the shots you do not take.", "Wayne Gretzky"],
    ["Rest when you are weary. Refresh and renew yourself.", "Ralph Marston"],
    ["Almost everything will work again if you unplug it for a few minutes, including you.", "Anne Lamott"],
    ["Happiness is not something ready made. It comes from your own actions.", "Dalai Lama"],
    ["Very little is needed to make a happy life; it is all within yourself.", "Marcus Aurelius"],
    ["The purpose of our lives is to be happy.", "Dalai Lama"],
    ["Gratitude turns what we have into enough.", "Aesop"],
    ["Sleep is the best meditation.", "Dalai Lama"],
    ["Doubt kills more dreams than failure ever will.", "Suzy Kassem"],
    ["Great things are done by a series of small things brought together.", "Vincent van Gogh"],
    ["Done is better than perfect.", "Sheryl Sandberg"],
    ["One day or day one. You decide.", "Unknown"],
    ["Do not count the days, make the days count.", "Muhammad Ali"],
    ["Success is not final, failure is not fatal: it is the courage to continue that counts.", "Winston Churchill"]
  ];

  /* ---------------- food table ----------------
     kcal / p(rotein) / c(arbs) / f(at) are per `base` of `u`.
     u: 'g' | 'ml' | 'pc' (piece)   |  gPer: grams in one bowl/cup/plate
  ------------------------------------------------ */
  const FOODS = [
    // grains & carbs
    { n:"rice", u:"g", base:100, kcal:130, p:2.7, c:28, f:.3, veg:1, kind:"carb", gPer:180, alt:["boiled rice","white rice","chawal","steamed rice"] },
    { n:"brown rice", u:"g", base:100, kcal:123, p:2.6, c:26, f:1, veg:1, kind:"carb", gPer:180 },
    { n:"roti", u:"pc", base:1, kcal:104, p:3.2, c:20, f:1.5, veg:1, kind:"carb", alt:["chapati","phulka","chapatti"] },
    { n:"paratha", u:"pc", base:1, kcal:210, p:4.5, c:28, f:9, veg:1, kind:"carb" },
    { n:"bread slice", u:"pc", base:1, kcal:75, p:2.6, c:14, f:1, veg:1, kind:"carb", alt:["bread","toast","white bread"] },
    { n:"brown bread slice", u:"pc", base:1, kcal:70, p:3.4, c:12, f:1, veg:1, kind:"carb", alt:["brown bread","whole wheat bread"] },
    { n:"oats", u:"g", base:100, kcal:389, p:16.9, c:66, f:6.9, veg:1, kind:"carb", gPer:40, alt:["oatmeal","porridge"] },
    { n:"poha", u:"g", base:100, kcal:130, p:2.6, c:27, f:1.4, veg:1, kind:"carb", gPer:180 },
    { n:"upma", u:"g", base:100, kcal:145, p:3.5, c:23, f:4.5, veg:1, kind:"carb", gPer:180 },
    { n:"idli", u:"pc", base:1, kcal:58, p:2, c:12, f:.4, veg:1, kind:"carb" },
    { n:"dosa", u:"pc", base:1, kcal:133, p:2.7, c:22, f:3.7, veg:1, kind:"carb", alt:["plain dosa"] },
    { n:"pasta", u:"g", base:100, kcal:158, p:5.8, c:31, f:.9, veg:1, kind:"carb", gPer:180 },
    { n:"noodles", u:"g", base:100, kcal:180, p:5, c:26, f:6, veg:1, kind:"carb", gPer:180, alt:["maggi","instant noodles"] },
    { n:"quinoa", u:"g", base:100, kcal:120, p:4.4, c:21, f:1.9, veg:1, kind:"carb", gPer:170 },
    { n:"sweet potato", u:"g", base:100, kcal:86, p:1.6, c:20, f:.1, veg:1, kind:"carb", gPer:150, alt:["shakarkandi"] },
    { n:"potato", u:"g", base:100, kcal:77, p:2, c:17, f:.1, veg:1, kind:"carb", gPer:150, alt:["aloo"] },
    { n:"corn", u:"g", base:100, kcal:96, p:3.4, c:21, f:1.5, veg:1, kind:"carb", gPer:150, alt:["bhutta","sweet corn"] },
    // protein
    { n:"boiled egg", u:"pc", base:1, kcal:78, p:6.3, c:.6, f:5.3, veg:0, kind:"protein", alt:["egg","eggs","anda"] },
    { n:"egg white", u:"pc", base:1, kcal:17, p:3.6, c:.2, f:.1, veg:0, kind:"protein" },
    { n:"omelette", u:"pc", base:1, kcal:154, p:11, c:1, f:12, veg:0, kind:"protein" },
    { n:"chicken breast", u:"g", base:100, kcal:165, p:31, c:0, f:3.6, veg:0, kind:"protein", gPer:150, alt:["chicken","grilled chicken"] },
    { n:"chicken curry", u:"g", base:100, kcal:180, p:15, c:5, f:11, veg:0, kind:"protein", gPer:200 },
    { n:"fish", u:"g", base:100, kcal:140, p:22, c:0, f:5, veg:0, kind:"protein", gPer:150, alt:["rohu","salmon","tuna","grilled fish"] },
    { n:"mutton", u:"g", base:100, kcal:258, p:25, c:0, f:17, veg:0, kind:"protein", gPer:150 },
    { n:"paneer", u:"g", base:100, kcal:265, p:18, c:1.2, f:21, veg:1, kind:"protein", gPer:100, alt:["cottage cheese"] },
    { n:"tofu", u:"g", base:100, kcal:76, p:8, c:1.9, f:4.8, veg:1, kind:"protein", gPer:100 },
    { n:"dal", u:"g", base:100, kcal:116, p:7.5, c:19, f:.8, veg:1, kind:"protein", gPer:200, alt:["lentils","daal","toor dal","moong dal"] },
    { n:"rajma", u:"g", base:100, kcal:127, p:8.7, c:22, f:.5, veg:1, kind:"protein", gPer:200, alt:["kidney beans"] },
    { n:"chole", u:"g", base:100, kcal:164, p:8.9, c:27, f:2.6, veg:1, kind:"protein", gPer:200, alt:["chickpeas","chana"] },
    { n:"soya chunks", u:"g", base:100, kcal:345, p:52, c:33, f:.5, veg:1, kind:"protein", gPer:50 },
    { n:"sprouts", u:"g", base:100, kcal:97, p:9, c:17, f:.5, veg:1, kind:"protein", gPer:100 },
    { n:"whey protein scoop", u:"pc", base:1, kcal:120, p:24, c:3, f:1.5, veg:1, kind:"protein", alt:["whey","protein shake","protein powder"] },
    // dairy
    { n:"milk", u:"ml", base:100, kcal:62, p:3.2, c:4.8, f:3.3, veg:1, kind:"dairy", gPer:200, alt:["doodh","glass of milk"] },
    { n:"curd", u:"g", base:100, kcal:61, p:3.5, c:4.7, f:3.3, veg:1, kind:"dairy", gPer:150, alt:["yogurt","dahi","greek yogurt"] },
    { n:"buttermilk", u:"ml", base:100, kcal:40, p:2.5, c:4.8, f:.9, veg:1, kind:"dairy", gPer:200, alt:["chaas","lassi"] },
    { n:"cheese slice", u:"pc", base:1, kcal:70, p:4, c:1, f:5.5, veg:1, kind:"dairy", alt:["cheese"] },
    { n:"butter", u:"g", base:100, kcal:717, p:.9, c:.1, f:81, veg:1, kind:"fat", gPer:10, alt:["makkhan"] },
    { n:"ghee", u:"g", base:100, kcal:900, p:0, c:0, f:100, veg:1, kind:"fat", gPer:10 },
    // veg & fruit
    { n:"mixed vegetables", u:"g", base:100, kcal:65, p:2.5, c:11, f:1.5, veg:1, kind:"veg", gPer:150, alt:["sabzi","vegetable curry","veggies"] },
    { n:"salad", u:"g", base:100, kcal:35, p:1.5, c:6, f:.4, veg:1, kind:"veg", gPer:150, alt:["green salad","cucumber salad"] },
    { n:"palak", u:"g", base:100, kcal:41, p:3, c:4, f:1.5, veg:1, kind:"veg", gPer:150, alt:["spinach","saag"] },
    { n:"broccoli", u:"g", base:100, kcal:34, p:2.8, c:7, f:.4, veg:1, kind:"veg", gPer:150 },
    { n:"banana", u:"pc", base:1, kcal:105, p:1.3, c:27, f:.4, veg:1, kind:"fruit", alt:["kela"] },
    { n:"apple", u:"pc", base:1, kcal:95, p:.5, c:25, f:.3, veg:1, kind:"fruit", alt:["seb"] },
    { n:"orange", u:"pc", base:1, kcal:62, p:1.2, c:15, f:.2, veg:1, kind:"fruit", alt:["santra"] },
    { n:"papaya", u:"g", base:100, kcal:43, p:.5, c:11, f:.3, veg:1, kind:"fruit", gPer:150 },
    { n:"watermelon", u:"g", base:100, kcal:30, p:.6, c:8, f:.2, veg:1, kind:"fruit", gPer:200 },
    { n:"mango", u:"pc", base:1, kcal:150, p:2, c:38, f:.6, veg:1, kind:"fruit", alt:["aam"] },
    { n:"guava", u:"pc", base:1, kcal:68, p:2.6, c:14, f:1, veg:1, kind:"fruit", alt:["amrud"] },
    { n:"berries", u:"g", base:100, kcal:52, p:.8, c:12, f:.3, veg:1, kind:"fruit", gPer:100, alt:["strawberry","blueberry"] },
    // nuts & snacks
    { n:"almonds", u:"pc", base:1, kcal:7, p:.26, c:.24, f:.6, veg:1, kind:"snack", alt:["badam","almond"] },
    { n:"walnuts", u:"pc", base:1, kcal:26, p:.6, c:.5, f:2.6, veg:1, kind:"snack", alt:["akhrot","walnut"] },
    { n:"peanuts", u:"g", base:100, kcal:567, p:26, c:16, f:49, veg:1, kind:"snack", gPer:30, alt:["moongphali"] },
    { n:"peanut butter", u:"g", base:100, kcal:588, p:25, c:20, f:50, veg:1, kind:"fat", gPer:15 },
    { n:"biscuit", u:"pc", base:1, kcal:55, p:.8, c:8, f:2.2, veg:1, kind:"snack", alt:["cookie","biscuits"] },
    { n:"samosa", u:"pc", base:1, kcal:262, p:4, c:30, f:14, veg:1, kind:"junk" },
    { n:"pizza slice", u:"pc", base:1, kcal:285, p:12, c:36, f:10, veg:1, kind:"junk", alt:["pizza"] },
    { n:"burger", u:"pc", base:1, kcal:354, p:16, c:29, f:19, veg:0, kind:"junk" },
    { n:"french fries", u:"g", base:100, kcal:312, p:3.4, c:41, f:15, veg:1, kind:"junk", gPer:120, alt:["fries"] },
    { n:"chips", u:"g", base:100, kcal:536, p:7, c:53, f:35, veg:1, kind:"junk", gPer:30 },
    { n:"chocolate", u:"g", base:100, kcal:546, p:4.9, c:61, f:31, veg:1, kind:"junk", gPer:30 },
    { n:"ice cream", u:"g", base:100, kcal:207, p:3.5, c:24, f:11, veg:1, kind:"junk", gPer:100 },
    { n:"gulab jamun", u:"pc", base:1, kcal:150, p:2, c:22, f:6, veg:1, kind:"junk", alt:["sweet","mithai"] },
    // common dishes
    { n:"sambar", u:"g", base:100, kcal:85, p:4, c:12, f:2.5, veg:1, kind:"protein", gPer:150 },
    { n:"rasam", u:"ml", base:100, kcal:45, p:1.8, c:7, f:1, veg:1, kind:"veg", gPer:150 },
    { n:"chutney", u:"g", base:100, kcal:150, p:3, c:8, f:12, veg:1, kind:"fat", gPer:30, alt:["coconut chutney"] },
    { n:"naan", u:"pc", base:1, kcal:262, p:9, c:45, f:5, veg:1, kind:"carb" },
    { n:"poori", u:"pc", base:1, kcal:101, p:2, c:12, f:5, veg:1, kind:"carb", alt:["puri"] },
    { n:"biryani", u:"g", base:100, kcal:180, p:7, c:24, f:6, veg:1, kind:"carb", gPer:250, alt:["chicken biryani","veg biryani"] },
    { n:"khichdi", u:"g", base:100, kcal:110, p:4, c:19, f:2, veg:1, kind:"carb", gPer:200 },
    { n:"pav bhaji", u:"g", base:100, kcal:145, p:3.5, c:20, f:6, veg:1, kind:"junk", gPer:250 },
    { n:"vada", u:"pc", base:1, kcal:133, p:4, c:15, f:6, veg:1, kind:"junk", alt:["medu vada"] },
    { n:"dhokla", u:"pc", base:1, kcal:60, p:2.5, c:9, f:1.5, veg:1, kind:"snack" },
    { n:"momos", u:"pc", base:1, kcal:45, p:2, c:6, f:1.3, veg:1, kind:"snack", alt:["momo","dumpling"] },
    { n:"sandwich", u:"pc", base:1, kcal:250, p:9, c:32, f:9, veg:1, kind:"carb", alt:["veg sandwich"] },
    { n:"halwa", u:"g", base:100, kcal:340, p:4, c:45, f:16, veg:1, kind:"junk", gPer:80 },
    { n:"jalebi", u:"pc", base:1, kcal:150, p:1, c:26, f:5, veg:1, kind:"junk" },
    { n:"protein bar", u:"pc", base:1, kcal:220, p:20, c:22, f:7, veg:1, kind:"snack" },
    { n:"makhana", u:"g", base:100, kcal:347, p:9.7, c:77, f:.1, veg:1, kind:"snack", gPer:30, alt:["fox nuts"] },
    { n:"roasted chana", u:"g", base:100, kcal:369, p:22, c:58, f:5, veg:1, kind:"snack", gPer:30 },
    { n:"hummus", u:"g", base:100, kcal:166, p:8, c:14, f:10, veg:1, kind:"protein", gPer:50 },
    // drinks
    { n:"tea", u:"ml", base:100, kcal:35, p:1, c:5, f:1.2, veg:1, kind:"drink", gPer:150, alt:["chai","milk tea"] },
    { n:"green tea", u:"ml", base:100, kcal:1, p:0, c:.2, f:0, veg:1, kind:"drink", gPer:200 },
    { n:"black coffee", u:"ml", base:100, kcal:2, p:.1, c:0, f:0, veg:1, kind:"drink", gPer:200 },
    { n:"coffee", u:"ml", base:100, kcal:40, p:1.5, c:5, f:1.5, veg:1, kind:"drink", gPer:150, alt:["latte","milk coffee"] },
    { n:"cold drink", u:"ml", base:100, kcal:42, p:0, c:10.6, f:0, veg:1, kind:"junk", gPer:250, alt:["soda","coke","pepsi","soft drink"] },
    { n:"fruit juice", u:"ml", base:100, kcal:54, p:.5, c:13, f:.1, veg:1, kind:"drink", gPer:200, alt:["juice","orange juice"] },
    { n:"coconut water", u:"ml", base:100, kcal:19, p:.7, c:3.7, f:.2, veg:1, kind:"drink", gPer:200, alt:["nariyal pani"] },
    { n:"water", u:"ml", base:100, kcal:0, p:0, c:0, f:0, veg:1, kind:"drink", gPer:250 }
  ];

  /* ---------------- meal building blocks ----------------
     Suggestions are generated by combining these, so the list
     effectively never runs out.
  ------------------------------------------------------- */
  const MEAL_PARTS = {
    breakfast: {
      base: [
        { n:"Masala oats", kcal:220, veg:1, tags:["quick"] },
        { n:"Vegetable poha", kcal:250, veg:1, tags:["quick"] },
        { n:"Vegetable upma", kcal:260, veg:1 },
        { n:"2 idli with sambar", kcal:210, veg:1 },
        { n:"1 plain dosa", kcal:180, veg:1 },
        { n:"2 multigrain toast", kcal:150, veg:1, tags:["quick"] },
        { n:"Overnight oats with chia", kcal:280, veg:1, tags:["quick","meal-prep"] },
        { n:"Besan chilla (2)", kcal:230, veg:1, tags:["high-protein"] },
        { n:"Moong dal chilla (2)", kcal:220, veg:1, tags:["high-protein"] },
        { n:"Poached eggs on toast", kcal:280, veg:0, tags:["high-protein"] },
        { n:"Vegetable sandwich (brown bread)", kcal:240, veg:1, tags:["quick"] },
        { n:"Sprouts chaat bowl", kcal:190, veg:1, tags:["high-protein","light"] },
        { n:"Ragi porridge", kcal:230, veg:1 },
        { n:"Paneer bhurji with roti", kcal:330, veg:1, tags:["high-protein"] },
        { n:"Egg bhurji with 2 roti", kcal:340, veg:0, tags:["high-protein"] },
        { n:"Greek yogurt parfait", kcal:250, veg:1, tags:["quick","high-protein"] },
        { n:"Idli with coconut chutney (3)", kcal:280, veg:1 },
        { n:"Uttapam with sambar", kcal:290, veg:1 },
        { n:"Daliya (broken wheat) bowl", kcal:220, veg:1 },
        { n:"Peanut butter banana toast", kcal:320, veg:1, tags:["quick"] }
      ],
      side: [
        { n:"2 boiled eggs", kcal:156, veg:0, tags:["high-protein"] },
        { n:"a bowl of curd", kcal:90, veg:1 },
        { n:"a glass of milk", kcal:124, veg:1 },
        { n:"a banana", kcal:105, veg:1 },
        { n:"a handful of almonds", kcal:70, veg:1 },
        { n:"an apple", kcal:95, veg:1 },
        { n:"a scoop of whey", kcal:120, veg:1, tags:["high-protein"] },
        { n:"seasonal fruit bowl", kcal:80, veg:1 },
        { n:"a boiled egg", kcal:78, veg:0 },
        { n:"paneer cubes (50g)", kcal:133, veg:1, tags:["high-protein"] },
        { n:"a glass of buttermilk", kcal:80, veg:1 },
        { n:"5 soaked walnuts", kcal:130, veg:1 }
      ],
      drink: [
        { n:"green tea", kcal:2 }, { n:"black coffee", kcal:4 },
        { n:"warm lemon water", kcal:6 }, { n:"masala chai (less sugar)", kcal:50 },
        { n:"coconut water", kcal:38 }, { n:"plain water", kcal:0 }
      ]
    },
    lunch: {
      base: [
        { n:"2 roti + dal", kcal:440, veg:1 },
        { n:"Brown rice + rajma", kcal:480, veg:1 },
        { n:"Jeera rice + chole", kcal:520, veg:1 },
        { n:"2 roti + paneer bhurji", kcal:490, veg:1, tags:["high-protein"] },
        { n:"Grilled chicken + rice", kcal:520, veg:0, tags:["high-protein"] },
        { n:"Fish curry + rice", kcal:500, veg:0, tags:["high-protein"] },
        { n:"Quinoa veg bowl", kcal:420, veg:1, tags:["light"] },
        { n:"Khichdi with ghee", kcal:400, veg:1, tags:["light"] },
        { n:"Vegetable pulao", kcal:430, veg:1 },
        { n:"2 roti + mixed sabzi", kcal:390, veg:1 },
        { n:"Chicken curry + 2 roti", kcal:530, veg:0, tags:["high-protein"] },
        { n:"Soya chunk curry + rice", kcal:470, veg:1, tags:["high-protein"] },
        { n:"Sambar rice", kcal:410, veg:1 },
        { n:"Egg curry + rice", kcal:490, veg:0, tags:["high-protein"] },
        { n:"Tofu stir fry + brown rice", kcal:430, veg:1, tags:["light","high-protein"] },
        { n:"Rajma rice bowl", kcal:500, veg:1 },
        { n:"Whole wheat veg wrap", kcal:400, veg:1, tags:["quick"] },
        { n:"Palak paneer + 2 roti", kcal:500, veg:1, tags:["high-protein"] },
        { n:"Curd rice with salad", kcal:380, veg:1, tags:["light"] },
        { n:"Grilled fish + quinoa", kcal:450, veg:0, tags:["high-protein","light"] }
      ],
      side: [
        { n:"green salad", kcal:40, veg:1 }, { n:"a bowl of curd", kcal:90, veg:1 },
        { n:"cucumber raita", kcal:70, veg:1 }, { n:"steamed veggies", kcal:60, veg:1 },
        { n:"a small bowl of sprouts", kcal:90, veg:1 }, { n:"roasted papad", kcal:45, veg:1 },
        { n:"lemon and onion salad", kcal:35, veg:1 }, { n:"a bowl of dal", kcal:120, veg:1 }
      ],
      drink: [
        { n:"buttermilk", kcal:80 }, { n:"plain water", kcal:0 },
        { n:"jeera water", kcal:5 }, { n:"coconut water", kcal:38 }, { n:"lemon water", kcal:10 }
      ]
    },
    dinner: {
      base: [
        { n:"2 roti + mixed sabzi", kcal:390, veg:1 },
        { n:"Grilled paneer salad", kcal:340, veg:1, tags:["light","high-protein"] },
        { n:"Vegetable soup + 1 toast", kcal:230, veg:1, tags:["light"] },
        { n:"Grilled chicken + salad", kcal:380, veg:0, tags:["high-protein","light"] },
        { n:"Moong dal khichdi", kcal:350, veg:1, tags:["light"] },
        { n:"2 roti + dal + salad", kcal:420, veg:1 },
        { n:"Stir-fried tofu and veggies", kcal:330, veg:1, tags:["light","high-protein"] },
        { n:"Egg curry + 2 roti", kcal:450, veg:0, tags:["high-protein"] },
        { n:"Paneer tikka + salad", kcal:400, veg:1, tags:["high-protein"] },
        { n:"Vegetable daliya", kcal:300, veg:1, tags:["light"] },
        { n:"Chicken soup + brown bread", kcal:290, veg:0, tags:["light","high-protein"] },
        { n:"Baked fish + steamed veg", kcal:360, veg:0, tags:["high-protein","light"] },
        { n:"Besan chilla with curd", kcal:320, veg:1, tags:["high-protein"] },
        { n:"Vegetable oats khichdi", kcal:310, veg:1, tags:["light"] },
        { n:"2 roti + lauki sabzi", kcal:330, veg:1, tags:["light"] },
        { n:"Sprout and veg salad bowl", kcal:260, veg:1, tags:["light","high-protein"] },
        { n:"Multigrain wrap with paneer", kcal:410, veg:1 },
        { n:"Dal palak + 1 roti", kcal:340, veg:1 }
      ],
      side: [
        { n:"clear soup", kcal:50, veg:1 }, { n:"a small salad", kcal:35, veg:1 },
        { n:"a bowl of curd", kcal:90, veg:1 }, { n:"roasted chana (30g)", kcal:110, veg:1 },
        { n:"steamed broccoli", kcal:50, veg:1 }
      ],
      drink: [
        { n:"warm turmeric milk", kcal:110 }, { n:"chamomile tea", kcal:2 },
        { n:"plain water", kcal:0 }, { n:"green tea", kcal:2 }
      ]
    },
    snack: {
      base: [
        { n:"Roasted chana bowl", kcal:150, veg:1 },
        { n:"Fruit bowl", kcal:120, veg:1 },
        { n:"Sprouts chaat", kcal:140, veg:1, tags:["high-protein"] },
        { n:"Boiled corn cup", kcal:130, veg:1 },
        { n:"Makhana (roasted)", kcal:110, veg:1 },
        { n:"Peanut butter toast", kcal:200, veg:1 },
        { n:"Greek yogurt with berries", kcal:160, veg:1, tags:["high-protein"] },
        { n:"Boiled eggs (2)", kcal:156, veg:0, tags:["high-protein"] },
        { n:"Handful of mixed nuts", kcal:170, veg:1 },
        { n:"Cucumber and carrot sticks with hummus", kcal:130, veg:1, tags:["light"] },
        { n:"Protein shake", kcal:150, veg:1, tags:["high-protein"] },
        { n:"Bhel with sprouts", kcal:180, veg:1 }
      ],
      side: [{ n:"", kcal:0 }],
      drink: [{ n:"green tea", kcal:2 }, { n:"lemon water", kcal:6 }, { n:"buttermilk", kcal:80 }, { n:"black coffee", kcal:4 }]
    }
  };

  /* ---------------- exercise table ----------------
     met = metabolic equivalent; kcal = met * 3.5 * kg / 200 * minutes
  ------------------------------------------------- */
  const EXERCISES = [
    { n:"walking", met:3.5, alt:["walk","walked","walking slow","stroll"] },
    { n:"brisk walking", met:4.8, alt:["fast walk","power walk","brisk walk"] },
    { n:"running", met:9.8, alt:["run","ran","jog","jogged","jogging","sprint","sprinted"] },
    { n:"cycling", met:7.5, alt:["cycle","cycled","bike","biked","biking","bicycle"] },
    { n:"swimming", met:8.0, alt:["swim","swam"] },
    { n:"skipping", met:11.0, alt:["jump rope","rope skipping","skipped rope"] },
    { n:"football", met:8.0, alt:["soccer"] },
    { n:"cricket", met:5.0 },
    { n:"badminton", met:5.5 },
    { n:"basketball", met:6.5 },
    { n:"tennis", met:7.3 },
    { n:"volleyball", met:4.0 },
    { n:"table tennis", met:4.0, alt:["ping pong"] },
    { n:"gym workout", met:6.0, alt:["gym","weight training","weights","lifting","lifted","strength training","workout","worked out"] },
    { n:"bodyweight workout", met:5.0, alt:["home workout","calisthenics"] },
    { n:"hiit", met:9.0, alt:["hiit workout","interval training","tabata"] },
    { n:"yoga", met:3.0, alt:["surya namaskar"] },
    { n:"pilates", met:3.8 },
    { n:"stretching", met:2.3, alt:["mobility","warm up","cool down"] },
    { n:"dancing", met:5.5, alt:["dance","danced","zumba"] },
    { n:"stair climbing", met:8.0, alt:["stairs","climbing stairs","climbed stairs"] },
    { n:"hiking", met:6.0, alt:["trekking","trek","hiked","hike"] },
    { n:"boxing", met:9.0, alt:["kickboxing","martial arts","karate"] },
    { n:"rowing", met:7.0, alt:["rowing machine"] },
    { n:"elliptical", met:5.0, alt:["cross trainer"] },
    { n:"treadmill", met:7.0 },
    { n:"plank", met:3.5 },
    { n:"cleaning", met:3.0, alt:["house work","housework","mopping"] },
    { n:"gardening", met:3.8 },
    { n:"squash", met:8.5 },
    { n:"kabaddi", met:7.0 },
    { n:"hockey", met:7.8 }
  ];

  /* rep-based moves: kcal per rep at 70kg, scaled by weight */
  const REP_MOVES = [
    { n:"pushups", kcal:0.5, alt:["push ups","push-up","pushup"] },
    { n:"squats", kcal:0.4, alt:["squat","bodyweight squats"] },
    { n:"pullups", kcal:1.0, alt:["pull ups","pull-up","pullup","chin ups"] },
    { n:"situps", kcal:0.3, alt:["sit ups","sit-up","crunches","crunch"] },
    { n:"burpees", kcal:0.9, alt:["burpee"] },
    { n:"lunges", kcal:0.35, alt:["lunge"] },
    { n:"jumping jacks", kcal:0.2, alt:["jumping jack"] }
  ];

  /* ---------------- workout suggestion pools ---------------- */
  const WORKOUTS = {
    morning: [
      { n:"10 min warm-up + 20 min brisk walk", min:30, met:4.5, level:"easy" },
      { n:"Surya Namaskar × 12 rounds", min:20, met:4.0, level:"easy" },
      { n:"20 min beginner yoga flow", min:20, met:3.0, level:"easy" },
      { n:"5 min skipping + 15 min bodyweight circuit", min:20, met:7.0, level:"medium" },
      { n:"30 min jog around the block", min:30, met:9.0, level:"medium" },
      { n:"Full-body dumbbell circuit (3 rounds)", min:35, met:6.0, level:"medium" },
      { n:"20 min HIIT: 40s work / 20s rest", min:20, met:9.0, level:"hard" },
      { n:"Push day: chest, shoulders, triceps", min:50, met:6.0, level:"hard" },
      { n:"Pull day: back and biceps", min:50, met:6.0, level:"hard" },
      { n:"Leg day: squats, lunges, calves", min:50, met:6.5, level:"hard" },
      { n:"Core circuit: plank, leg raise, russian twist", min:20, met:4.5, level:"medium" },
      { n:"Stair climb intervals × 10", min:20, met:8.0, level:"medium" },
      { n:"Mobility and stretching routine", min:15, met:2.5, level:"easy" },
      { n:"40 min cycling at easy pace", min:40, met:6.0, level:"medium" },
      { n:"Sprint intervals: 8 × 100m", min:25, met:9.5, level:"hard" },
      { n:"Shadow boxing 5 × 3 min rounds", min:25, met:8.0, level:"medium" },
      { n:"Bodyweight pyramid: pushups and squats", min:25, met:5.5, level:"medium" },
      { n:"Brisk 5k walk", min:50, met:4.8, level:"easy" }
    ],
    daily: [
      { n:"Evening football with friends", min:60, met:8.0 },
      { n:"Play cricket in the park", min:60, met:5.0 },
      { n:"30 min badminton", min:30, met:5.5 },
      { n:"Walk after dinner", min:20, met:3.5 },
      { n:"Cycle to the market instead of driving", min:25, met:7.5 },
      { n:"Take the stairs all day", min:15, met:8.0 },
      { n:"Swim a few laps", min:30, met:8.0 },
      { n:"Table tennis with a friend", min:30, met:4.0 },
      { n:"Dance to 5 songs", min:20, met:5.5 },
      { n:"Weekend trek or long hike", min:90, met:6.0 },
      { n:"Basketball half-court game", min:45, met:6.5 },
      { n:"Volleyball on the weekend", min:45, met:4.0 },
      { n:"Evening jog at the park", min:30, met:9.0 },
      { n:"Household cleaning sprint", min:30, met:3.0 },
      { n:"Kabaddi with the local group", min:40, met:7.0 },
      { n:"20 min home stretching before bed", min:20, met:2.3 }
    ]
  };

  /* ---------------- budget models ---------------- */
  const BUDGET_MODELS = [
    { id:"50-30-20", name:"50 / 30 / 20", need:50, want:30, save:20, note:"The balanced classic. Good default for most people." },
    { id:"60-30-10", name:"60 / 30 / 10", need:60, want:30, save:10, note:"For high fixed costs — rent and bills eat a bigger share." },
    { id:"70-20-10", name:"70 / 20 / 10", need:70, want:20, save:10, note:"Tight months, or a low income relative to city costs." },
    { id:"40-30-30", name:"40 / 30 / 30", need:40, want:30, save:30, note:"Aggressive saving. Best when your needs are genuinely low." },
    { id:"80-10-10", name:"80 / 10 / 10", need:80, want:10, save:10, note:"Survival mode. Use it to stabilise, not to stay." },
    { id:"custom",   name:"Custom split", need:50, want:30, save:20, note:"Set your own three numbers — they must total 100." }
  ];

  /* ---------------- vision → daily habit templates ----------------
     Matched against the user's 5-year answer to build the planner.
  ------------------------------------------------------------------ */
  const VISION_TRACKS = [
    {
      id:"fitness",
      label:"Physical fitness",
      keywords:["fit","fitness","gym","muscle","weight","lean","abs","health","healthy","strong","strength","body","physique","marathon","athlete","sports","yoga","slim","bulk"],
      tasks:[
        { t:"Workout session", min:45, slot:"morning", pri:"high", tag:"fitness" },
        { t:"Hit your protein target for the day", min:10, slot:"anytime", pri:"medium", tag:"fitness" },
        { t:"10,000 steps", min:30, slot:"evening", pri:"medium", tag:"fitness" },
        { t:"Sleep 7+ hours (lights out on time)", min:15, slot:"night", pri:"high", tag:"fitness", at:"22:45" },
        { t:"Drink 3 litres of water", min:5, slot:"anytime", pri:"low", tag:"fitness" }
      ]
    },
    {
      id:"career",
      label:"Career growth",
      keywords:["job","career","promotion","manager","engineer","developer","doctor","lawyer","designer","company","corporate","work","salary","package","senior","lead","position","cracked","placement","interview"],
      tasks:[
        { t:"Deep work block on your main project", min:90, slot:"morning", pri:"high", tag:"career" },
        { t:"Learn one new skill topic", min:45, slot:"evening", pri:"high", tag:"career" },
        { t:"Update notes / portfolio with today's work", min:15, slot:"night", pri:"low", tag:"career" },
        { t:"Reach out to one person in your field", min:15, slot:"anytime", pri:"medium", tag:"career" }
      ]
    },
    {
      id:"study",
      label:"Studies & exams",
      keywords:["exam","study","upsc","neet","jee","gate","cat","college","degree","topper","rank","cgpa","marks","school","board","phd","masters","scholarship","university","student"],
      tasks:[
        { t:"Focused study session (syllabus topic)", min:90, slot:"morning", pri:"high", tag:"study" },
        { t:"Revise yesterday's topic", min:30, slot:"evening", pri:"high", tag:"study" },
        { t:"Solve a practice set / previous paper", min:60, slot:"evening", pri:"medium", tag:"study" },
        { t:"Make short notes for weak areas", min:20, slot:"night", pri:"low", tag:"study" }
      ]
    },
    {
      id:"business",
      label:"Business & side income",
      keywords:["business","startup","entrepreneur","founder","company of my own","shop","brand","clients","freelance","agency","crore","lakh","revenue","profit","scale","own business","product"],
      tasks:[
        { t:"Work on the business — one revenue-moving task", min:90, slot:"morning", pri:"high", tag:"business" },
        { t:"Talk to one customer or prospect", min:30, slot:"evening", pri:"high", tag:"business" },
        { t:"Review numbers: sales, costs, runway", min:20, slot:"night", pri:"medium", tag:"business" },
        { t:"Post or share something about your work", min:20, slot:"anytime", pri:"low", tag:"business" }
      ]
    },
    {
      id:"money",
      label:"Financial freedom",
      keywords:["rich","wealth","money","financial","finance","savings","save","invest","investment","debt free","loan","house","car","property","crore","retire","passive income","portfolio","stocks"],
      tasks:[
        { t:"Log today's expenses", min:10, slot:"night", pri:"high", tag:"money" },
        { t:"Read / learn about investing for 20 minutes", min:20, slot:"evening", pri:"medium", tag:"money" },
        { t:"Move today's saving into your savings pot", min:10, slot:"night", pri:"medium", tag:"money" },
        { t:"Say no to one impulse purchase", min:5, slot:"anytime", pri:"low", tag:"money" }
      ]
    },
    {
      id:"creative",
      label:"Creative craft",
      keywords:["writer","write","music","singer","artist","paint","draw","photography","youtube","content","creator","film","actor","dance","design","poet","novel","channel","instagram"],
      tasks:[
        { t:"Practise your craft (no phone)", min:60, slot:"evening", pri:"high", tag:"creative" },
        { t:"Publish or share one small piece of work", min:30, slot:"evening", pri:"medium", tag:"creative" },
        { t:"Study one creator you admire", min:20, slot:"night", pri:"low", tag:"creative" }
      ]
    },
    {
      id:"mind",
      label:"Peace of mind",
      keywords:["peace","peaceful","calm","happy","happiness","stress","anxiety","mental","meditate","meditation","balance","content","spiritual","mindful","relax","travel","family","settled"],
      tasks:[
        { t:"10 minutes of meditation or breathing", min:10, slot:"morning", pri:"medium", tag:"mind" },
        { t:"Write 3 lines in your journal", min:10, slot:"night", pri:"low", tag:"mind" },
        { t:"One hour fully off the phone", min:60, slot:"evening", pri:"medium", tag:"mind" },
        { t:"Call or message someone you love", min:15, slot:"evening", pri:"low", tag:"mind" }
      ]
    },
    {
      id:"skill",
      label:"Language & skills",
      keywords:["language","english","speak","communication","coding","code","programming","ai","data","skill","learn","course","certification","public speaking","guitar","cooking"],
      tasks:[
        { t:"Practise your skill for 45 minutes", min:45, slot:"evening", pri:"high", tag:"skill" },
        { t:"Apply what you learnt on a tiny project", min:30, slot:"evening", pri:"medium", tag:"skill" },
        { t:"Review flashcards / notes", min:15, slot:"night", pri:"low", tag:"skill" }
      ]
    }
  ];

  /* base tasks everyone gets */
  const BASE_TASKS = [
    { t:"Make the bed and get ready", min:15, slot:"morning", pri:"low", tag:"routine" },
    { t:"Plan the day — check today's list", min:10, slot:"morning", pri:"medium", tag:"routine" },
    { t:"Eat a proper breakfast", min:20, slot:"morning", pri:"medium", tag:"food", at:"08:00" },
    { t:"Eat a proper lunch", min:30, slot:"afternoon", pri:"medium", tag:"food", at:"13:00" },
    { t:"Eat a light dinner", min:30, slot:"night", pri:"medium", tag:"food", at:"20:30" },
    { t:"Review the day and tick off what's done", min:10, slot:"night", pri:"low", tag:"routine" }
  ];

  const OCCUPATION_TASKS = {
    student:   { t:"College / school hours", tag:"fixed", pri:"high" },
    employed:  { t:"Work hours", tag:"fixed", pri:"high" },
    freelancer:{ t:"Client work block", tag:"fixed", pri:"high" }
  };

  const HAPPY_TASK = { min:45, slot:"evening", pri:"low", tag:"joy" };

  return { QUOTES, FOODS, MEAL_PARTS, EXERCISES, REP_MOVES, WORKOUTS, BUDGET_MODELS, VISION_TRACKS, BASE_TASKS, OCCUPATION_TASKS, HAPPY_TASK };
})();
