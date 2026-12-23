import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // My profile
  'settings.me.colour': { title: 'Colour', text: 'Yeh aap ka rang hai jo aap ke naam ke gol nishaan (avatar) par lagta hai. Isi rang se lists mein pata chalta hai ke kaunsa kaam ya entry aap ki hai. Koi bhi rang chunein, phir Save profile dabayein.' },
  'settings.me.save': { title: 'Save profile', text: 'Is se aap ka naam, title, phone aur rang save ho jata hai. Team ke sab log yahi naam aur rang dekhte hain. Kuch badalne ke baad isay zaroor dabayein, warna tabdeeli save nahi hogi.' },
  'settings.me.password': { title: 'Change password', text: 'Is se aap apna password badal sakte hain. Admin ne jo password diya tha, pehli dafa sign in ke baad usay apne password se badal lein. Agar lagta hai kisi aur ko aap ka password pata hai, to foran badlein.' },
  'settings.theme.light': { title: 'Light', text: 'Is se app safed background aur gehre text ke saath dikhti hai. Din ki roshni mein ya bahar parhna aasaan hota hai. Yeh sirf isi device par lagta hai.' },
  'settings.theme.dark': { title: 'Dark', text: 'Is se app gehre background aur halke text ke saath dikhti hai. Raat ko aankhon par kam zor parta hai. Yeh sirf isi device par lagta hai.' },
  'settings.theme.system': { title: 'Same as device', text: 'Is se app wahi rang leti hai jo aap ke phone ya computer ki setting hai. Agar phone raat ko khud dark ho jata hai, to app bhi dark ho jayegi. Samajh na aaye to yahi rehne dein.' },
  'settings.me.switch': { title: 'Switch person', text: 'On-device mode mein ek hi device par kai log baari baari kaam karte hain. Is se app us shakhs ke naam par chalne lagti hai, aur ab jo bhi add hoga woh usi ke naam par jayega. Device kisi aur ko dene se pehle isay dabayein.' },
  'settings.me.sign_out': { title: 'Sign out', text: 'Is se aap is device par app se bahar nikal jate hain. Dobara aane ke liye username aur password chahiye hoga. Kisi aur ka phone ya computer istemal kiya ho, to kaam ke baad zaroor sign out karein.' },

  // People and roles
  'settings.people.add': { title: 'Add a person', text: 'Is se team ke kisi naye shakhs ko app ka login milta hai. Naam, username, password aur role likh dein, phir app ka link aur password usay khud bhej dein. Koi naya banda team mein aaye to yahan se add karein.' },
  'settings.people.role': { title: 'Role', text: 'Role se tay hota hai ke us role wale log app mein kya dekh aur kya kar sakte hain, jaise paisa dekhna ya ideas add karna. Isay dabane se role ki ijazatein khulti hain jinhein aap badal sakte hain. Admin role badla nahi ja sakta.' },
  'settings.people.new_role': { title: 'New role', text: 'Is se naya role banta hai, jaise Designer ya Accountant. Naam rakhein aur chunein ke is role wale kya dekh aur kya kar sakte hain. Jab kisi ko baaki team se kam ya zyada ikhtiyar dena ho, tab naya role banayein.' },
  'settings.people.set_password': { title: 'Save password', text: 'Is se is shakhs ka naya password save ho jata hai. Jab koi apna password bhool jaye to yahan naya bana dein aur usay khud bata dein. Sign in ke baad woh apna password khud badal lega.' },
  'settings.people.delete_role': { title: 'Delete role', text: 'Is se yeh role hamesha ke liye mit jata hai. Pehle is role ke logon ko koi aur role de dein. Sirf woh role delete karein jo ab kisi kaam ka nahi.' },

  // Owners and shares
  'settings.owners.add': { title: 'Add owner', text: 'Is se company ka naya maalik (owner) add hota hai, chahe woh app istemal kare ya na kare. Add karne ke baad Change shares se us ka hissa tay karein. Jab koi naya partner company mein shamil ho, tab yahan se add karein.' },
  'settings.owners.owner': { title: 'Owner', text: 'Yeh company ka ek maalik hai, aur daayein taraf profit mein us ka hissa likha hai. Isay dabane se us ka naam, rang, contact aur notes badal sakte hain. Agar woh company chhor de, to yahin se Mark as left karein.' },
  'settings.owners.change_shares': { title: 'Change shares', text: 'Is se tay hota hai ke har owner ko profit ka kitna hissa milega aur company ka kitna hissa us ka hai. Nayi shares ek tareekh se lagti hain, aur purane profit splits apni purani shares par hi rehte hain. Jab koi naya partner aaye ya hisse badlein, tab isay istemal karein.' },
  'settings.owners.split_evenly': { title: 'Split evenly', text: 'Is se profit sab owners mein barabar baant diya jata hai, jaise do owners hon to dono ko 50%. Is ke baad bhi aap har hissa haath se badal sakte hain.' },
  'settings.owners.same': { title: 'Ownership is the same as profit share', text: 'Jab yeh on ho to har owner company ka utna hi hissa rakhta hai jitna profit leta hai. Agar kisi ka company mein hissa us ke profit se alag hai, jaise kisi ne paisa lagaya hai magar profit kam leta hai, to isay off karein. Off karne par har owner ke liye alag Owns ka khana aa jata hai.' },
  'settings.owners.leave': { title: 'Mark as left', text: 'Is se yeh owner company chhor dene wala maana jata hai. Us ke purane profit splits aur hisaab mehfooz rehte hain. Pehle Change shares se us ka hissa 0% kar dein, phir isay dabayein.' },
  'settings.owners.bring_back': { title: 'Bring back', text: 'Is se company chhor chuka owner dobara owner ban jata hai. Wapas laane ke baad Change shares se us ka naya hissa tay karein. Jab koi purana partner wapas aaye tab isay istemal karein.' },

  // Money accounts
  'settings.accounts.add': { title: 'Add an account', text: 'Is se naya money account banta hai, jaise bank, JazzCash ya office ka cash. Har entry batati hai ke paisa kis account mein aaya ya kis se gaya. Jahan bhi company ka paisa rakha jata hai, us ka account yahan bana lein.' },
  'settings.accounts.account': { title: 'Money account', text: 'Yeh woh jagah hai jahan company ka paisa rakha hai, aur daayein taraf us ka abhi ka balance hai. Isay dabane se naam, qisam aur notes badal sakte hain, ya account chhupa sakte hain. Balance sirf entries se badalta hai, taake hisaab poora rahe.' },
  'settings.accounts.hide': { title: 'Hide', text: 'Is se yeh account nayi entries mein chunne ke liye nahi aata, magar us ki purani history mehfooz rehti hai. Jo bank account ya wallet ab istemal nahi hota, usay chhupa dein. Baad mein Show again se wapas la sakte hain.' },
  'settings.accounts.show': { title: 'Show again', text: 'Is se chhupa hua account phir se nayi entries mein chunne ke liye aa jata hai. Band kiya hua account dobara istemal karna ho to isay dabayein.' },

  // Categories
  'settings.categories.expense': { title: 'Expenses', text: 'Is se kharchon ki categories nazar aati hain, jaise kiraya, tankhwah ya software. Har kharche ki entry mein in mein se ek chuni jati hai. Isi se reports batati hain ke paisa kahan ja raha hai.' },
  'settings.categories.income': { title: 'Sales', text: 'Is se sales aur aamdani ki categories nazar aati hain, jaise website, app ya maintenance. Har sale ki entry mein in mein se ek chuni jati hai. Isi se reports batati hain ke paisa kahan se aa raha hai.' },
  'settings.categories.idea': { title: 'Ideas', text: 'Is se ideas ki categories nazar aati hain, jaise marketing ya naya product. Har idea ko ek category di ja sakti hai taake milte julte ideas saath rahein. Ideas zyada ho jayein to categories se dhoondhna aasaan hota hai.' },
  'settings.categories.add': { title: 'Add', text: 'Is se likhe hue naam ki nayi category ban jati hai. Phir woh nayi entries ya ideas mein chunne ke liye aa jati hai. Jab koi kharcha ya sale kisi category mein fit na ho, tab nayi bana lein.' },
  'settings.categories.colour': { title: 'Category colour', text: 'Is se category ka rang badalta hai. Yeh rang lists aur reports mein category ke saath nazar aata hai, taake pehchanna aasaan ho. Dabayein, phir neeche se koi rang chunein.' },

  // Company
  'settings.company.save': { title: 'Save company settings', text: 'Is se company ki saari tabdeeliyan save ho jati hain, jaise naam, number style aur time zone. Jab tak aap isay nahi dabate, koi tabdeeli lagu nahi hoti. Neeche "changes that aren’t saved" likha ho to isay zaroor dabayein.' },
  'settings.company.approval': { title: 'Every owner approves a profit split', text: 'Jab yeh on ho to profit split tab tak lagu nahi hota jab tak saare owners usay approve na kar dein. Is se kisi ek owner ki galti ya jaldbazi se paisa nahi batta. Isay sirf admin badal sakta hai.' },

  // Data and history
  'settings.data.export': { title: 'Download backup', text: 'Is se company ka saara data ek file mein download ho jata hai: paisa, projects, ideas, plans aur settings. Yeh file apne paas mehfooz rakhein. Mahine mein ek dafa, ya kisi bari tabdeeli se pehle, backup zaroor lein.' },
  'settings.data.restore': { title: 'Restore', text: 'Is se delete ki hui cheez wapas apni jagah aa jati hai, aur app aap ko wahan le jati hai. Delete hui cheezen 30 din tak yahan rehti hain. Galti se kuch delete ho jaye to yahan se wapas le aayein.' },
  'settings.data.show_older': { title: 'Show older', text: 'Is se tabdeeliyon ki list mein purane record bhi aa jate hain. Pehle sirf taaza record dikhte hain taake page jaldi khule. Kisi purani tabdeeli ko dhoondhna ho to isay dabate jayein.' },
}

export default texts
