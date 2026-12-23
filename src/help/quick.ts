import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // Add something: Work
  'quick.task': { title: 'Task', text: 'Yahan se aap naya kaam (task) bana sakte hain. Kaam kya hai, kis ke zimme hai aur kab tak karna hai, likh dein. Koi kaam yaad aaye ya kisi ko kaam dena ho, to foran yahan se add karein taake bhool na jaye.' },
  'quick.meeting': { title: 'Meeting', text: 'Is se nayi meeting banti hai: kab hai, kaun aayega aur kis baat par baat hogi. Meeting ke baad notes aur faisle bhi isi mein likhe ja sakte hain. Kisi client ya team ke saath milna tay ho to yahan add karein.' },
  'quick.project': { title: 'Project', text: 'Is se naya project banta hai, yani kisi client ke liye kiya jane wala kaam. Is mein kaam ki qeemat, payments aur deadlines rakhi jati hain. Jab koi naya order ya kaam mile, to us ka project yahan se banayein.' },
  'quick.client': { title: 'Client', text: 'Is se naya client add hota hai, yani woh shakhs ya company jis ke liye aap kaam karte hain ya jisay bechte hain. Naam aur contact likh dein, phir us ke projects aur payments us ke saath jurte jayenge. Koi naya customer mile to pehle yahan add karein.' },

  // Add something: Money
  'quick.income': { title: 'Sale or income', text: 'Is se woh paisa likha jata hai jo company mein aaya, jaise kisi client ki payment ya koi sale. Amount, account aur category likh dein. Paisa aate hi entry kar dein, taake hisaab hamesha theek rahe.' },
  'quick.expense': { title: 'Expense', text: 'Is se company ka kharcha likha jata hai, jaise kiraya, bijli ka bill ya software. Amount, kis account se gaya aur category likh dein. Har kharcha usi din likh lein, warna mahine ke aakhir mein yaad nahi rehta.' },
  'quick.transfer': { title: 'Move between accounts', text: 'Is se paisa company ke ek account se doosre mein jata hai, jaise cash bank mein jama karwana. Is se company ka kul paisa nahi badalta, sirf us ki jagah badalti hai. Jab bhi paisa ek jagah se doosri jagah jaye, yahan likhein.' },
  'quick.bill': { title: 'Bill', text: 'Is se aane wala bill yaad rakha jata hai, ek dafa ka ya har mahine ka, jaise internet ya kiraya. Due date par app aap ko yaad dilati hai. Pay karne par woh kharche ki entry ban jata hai.' },
  'quick.borrowed': { title: 'Borrowed money', text: 'Is se woh qarz likha jata hai jo company ne kisi se liya aur wapas karna hai. Kis se liya, kitna liya aur kis account mein aaya, likh dein. Phir app batati rahegi ke kitna wapas karna baqi hai.' },
  'quick.lent': { title: 'Lent money', text: 'Is se woh paisa likha jata hai jo company ne kisi ko diya aur wapas aana hai. Kis ko diya aur kitna diya, likh dein. App yaad rakhti hai ke kis se kitna lena baqi hai.' },
  'quick.split': { title: 'Profit split', text: 'Is se company ka profit owners mein baanta jata hai. App har owner ka hissa aur reserve khud hisaab kar ke dikhati hai, aur aap chahein to badal sakte hain. Mahine ya quarter ke aakhir mein profit baantna ho to yahan se shuru karein.' },
  'quick.other': { title: 'Other money entry', text: 'Is se baaqi qisam ki money entries banti hain, jaise owner ka paisa lagana, owner advance, reserve mein daalna ya qarz wapas karna. Pehle chunein ke kya hua, phir amount likhein. Jo entry upar wali kisi qisam mein na aaye, woh yahan se karein.' },

  // Add something: Ideas
  'quick.voice': { title: 'Record a voice idea', text: 'Is se aap idea bol kar record kar sakte hain, likhne ki zaroorat nahi. Mic dabayein, apni baat bolein aur save karein. Chalte phirte koi khayal aaye to foran record kar lein, partner baad mein sun lega.' },
  'quick.write': { title: 'Write an idea', text: 'Is se aap idea likh kar save karte hain, title aur details ke saath. Category bhi de sakte hain taake baad mein dhoondhna aasaan ho. Jab idea tafseel se samjhana ho, to likhna behtar hai.' },

  // Add something: Plans
  'quick.goal': { title: 'Goal', text: 'Is se naya goal banta hai, jaise is quarter mein 10 lakh ki sales. Target aur tareekh likh dein. Sales, profit aur clients wale goals entries se khud update hote rehte hain.' },
  'quick.decision': { title: 'Decision', text: 'Is se team ka koi faisla likh kar mehfooz ho jata hai: kya tay hua, kyun hua aur kab hua. Baad mein kisi ko yaad nahi rakhna parta ke kis ne kya kaha tha. Meeting ya baat cheet mein koi faisla ho to foran yahan likh dein.' },
  'quick.doc': { title: 'Document', text: 'Is se naya document banta hai, jaise strategy, roadmap, development plan ya note. Har qisam ke document mein pehle se headings hoti hain, aap bas unhein bhar dein. Koi plan ya tareeqa likh kar sab ke saath share karna ho to yahan se shuru karein.' },
  'quick.doc.strategy': { title: 'Strategy', text: 'Is se strategy ka document banta hai: business kahan ja raha hai aur wahan kaise pahunchega. Headings pehle se bani hoti hain, aap unhein bhar dein. Saal ya quarter ka bara plan likhna ho to yeh chunein.' },
  'quick.doc.roadmap': { title: 'Roadmap', text: 'Is se roadmap banta hai: is mahine kya hoga, agle mahine kya aur baad mein kya. Is se team ko pata rehta hai ke pehle kya karna hai. Kaamon ki tarteeb tay karni ho to yeh chunein.' },
  'quick.doc.dev_plan': { title: 'Development plan', text: 'Is se kisi product ya app ka plan banta hai: masla kya hai, kis ke liye hai aur kaun se features honge. Kaam shuru karne se pehle sab ek hi baat samajh lete hain. Naya product banana ho to yeh chunein.' },
  'quick.doc.sop': { title: 'How we do things', text: 'Is mein kisi baar baar hone wale kaam ke steps likhe jate hain, jaise naya client shuru karna. Is se har koi kaam ek hi tareeqe se karta hai aur naye bande ko seekhna aasaan hota hai. Jo kaam aap har dafa samjhate hain, us ke steps yahan likh dein.' },
  'quick.doc.note': { title: 'Note', text: 'Is se khaali page khulta hai jis mein aap kuch bhi likh sakte hain. Is mein pehle se koi headings nahi hoti. Jo baat kisi aur qisam mein fit na ho, woh note mein likh dein.' },
  'quick.back': { title: 'Back', text: 'Is se aap "Add something" ki poori list par wapas chale jate hain. Galat cheez chun li ho to isay dabayein aur koi doosri chunein.' },
}

export default texts
