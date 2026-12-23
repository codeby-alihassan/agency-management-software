import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // Tasks
  'work.tasks.new': { title: 'New task', text: 'Is se naya task banta hai. Kaam kya hai, kis ke zimme hai aur kab tak karna hai, likh dein. Jab bhi koi kaam yaad aaye, foran yahan add kar dein taake bhool na jaye.' },
  'work.tasks.who': { title: 'Whose tasks', text: 'Yahan se chunein ke kis ke tasks nazar aayein: sirf aap ke, poori team ke, ya kisi ek bande ke. Aap ki pasand yaad rehti hai, agli dafa bhi wahi list khulti hai. Kisi ka kaam check karna ho to yahan us ka naam chun lein.' },
  'work.tasks.who.me': { title: 'My tasks', text: 'Sirf woh tasks dikhte hain jo aap ko diye gaye hain. Roz apna kaam dekhne ke liye yeh sab se behtar hai.' },
  'work.tasks.who.all': { title: 'Everyone', text: 'Poori team ke tasks ek saath dikhte hain, aur woh bhi jo abhi kisi ko nahi diye gaye. Is se pata chalta hai ke company mein kul kitna kaam baqi hai.' },
  'work.task.done': { title: 'Mark as done', text: 'Is gol nishaan ko dabane se task mukammal (done) ho jata hai. Dobara dabayein to task phir se khula ho jata hai. Kaam khatam hote hi isay dabayein taake sab ko pata chal jaye.' },
  'work.task.delete': { title: 'Delete task', text: 'Is se yeh task list se hat kar trash mein chala jata hai. Sirf tab use karein jab task ghalti se bana ho ya ab is ki zaroorat na ho. Kaam ho gaya ho to delete na karein, done mark karein.' },

  // Meetings
  'work.meetings.new': { title: 'New meeting', text: 'Is se nayi meeting banti hai: kab hai, kahan hai aur kaun aayega. Agenda pehle se likh dein taake sab tayyar ho kar aayein. Meeting ke baad notes, faisle aur kaam isi meeting mein likhein.' },
  'work.meeting.edit': { title: 'Edit meeting', text: 'Is se meeting ka naam, din, waqt, jagah, log aur agenda badal sakte hain. Meeting ka waqt ya log badal jayein to yahan theek kar dein.' },
  'work.meeting.record': { title: 'Record', text: 'Is se meeting ki awaaz record ho kar isi meeting mein save ho jati hai. Poori meeting record karein, ya baad mein ek chhota sa khulasa bol dein. Jo meeting mein nahi tha, woh baad mein sun sakta hai.' },

  // Calendar
  'work.calendar.prev': { title: 'Previous month', text: 'Is se pichla mahina khulta hai. Purani meetings, payments aur deadlines dekhni hon to isay dabayein.' },
  'work.calendar.next': { title: 'Next month', text: 'Is se agla mahina khulta hai. Aane wale kaam, meetings, payments aur bills pehle se dekhne ke liye isay dabayein.' },
  'work.calendar.today': { title: 'Today', text: 'Yeh seedha is mahine par wapas le aata hai, aur list aaj ke din se shuru hoti hai. Doosre mahine dekhne ke baad wapas aana ho to isay dabayein.' },
  'work.calendar.earlier': { title: 'Show earlier days', text: 'Is mahine ke guzre hue din chhupe rehte hain taake list aaj se shuru ho. Isay dabane se pichle din bhi nazar aate hain, aur dobara dabane se phir chhup jate hain.' },
  'work.calendar.task': { title: 'Task', text: 'Is se calendar par naya task banta hai. Is mahine mein aaj ki tareekh, warna mahine ki pehli tareekh khud lag jati hai. Kisi khaas din ka kaam ho to us din ke saath wala + dabayein.' },
  'work.calendar.meeting': { title: 'Meeting', text: 'Is se calendar par nayi meeting banti hai. Is mahine mein aaj ka din, warna mahine ka pehla din khud lag jata hai, aur waqt 11 baje. Din aur waqt form mein badal sakte hain.' },

  // Projects
  'work.projects.new': { title: 'New project', text: 'Is se naya project banta hai, yani kisi client ke liye kiya jane wala kaam. Is mein qeemat, payments, deadline aur team rakhi jati hai. Jab bhi koi naya order ya lead aaye, yahan add karein.' },
  'work.project.stage': { title: 'Stage', text: 'Yeh batata hai ke project kis marhale (stage) mein hai, jaise lead, proposal, kaam jari ya delivered. Isay dabayein aur nayi stage chunein, woh foran save ho jati hai. Har tabdeeli par stage update rakhein taake sab ko sahi haal pata ho.' },
  'work.project.edit': { title: 'Edit project', text: 'Is se project ki saari tafseel badal sakte hain: naam, client, qeemat, deadline, team aur links. Koi baat badal jaye to yahan theek kar dein.' },
  'work.project.payment': { title: 'Record a payment', text: 'Client se paisa mile to isay dabayein. Payment is project ke naam par likhi jati hai aur project ka Received barh jata hai. Jitna baqi hai woh amount khud bhar jata hai, zaroorat ho to badal dein.' },
  'work.project.addPayment': { title: 'Add', text: 'Is se payment plan mein nayi qist add hoti hai, jaise advance, design approval ya delivery. Naam, amount aur tareekh likh dein. Is se yaad rehta hai ke client se kab kitna paisa aana hai.' },
  'work.project.step': { title: 'Payment step', text: 'Yeh payment plan ki ek qist hai. Hara nishaan matlab poori mil gayi, narangi matlab kuch mili, aur grey matlab abhi kuch nahi mila. Tareekh guzar jaye aur paisa na aaye to likhai laal ho jati hai.' },
  'work.project.received': { title: 'Received', text: 'Payment plan ki yeh qist mil jaye to isay dabayein. Is qist ka baqi amount bhar kar payment form khulta hai. Save karne par yeh qist mili hui gin li jati hai.' },
  'work.project.expense': { title: 'Add expense', text: 'Is project par hone wala kharcha likhein, jaise hosting, domain ya freelancer ki payment. Kharcha project ke profit se minus hota hai. Is se pata chalta hai ke project se asal mein kitna bacha.' },
  'work.project.split': { title: 'Split this profit', text: 'Is se profit split ka page khulta hai, jahan is project ka bacha hua profit owners mein un ke hisse ke mutabiq baanta jata hai. Payment mil jaye aur kharche likh diye jayein, tab isay use karein.' },
  'work.project.shares': { title: 'Set project shares', text: 'Aam taur par profit company ke usual percentages se baanta jata hai. Agar is project ki deal alag thi, to yahan is project ke liye har owner ka alag hissa likh dein. Sab hisse mil kar 100% hone chahiye.' },
  'work.project.sharesChange': { title: 'Change project shares', text: 'Is project ke liye owners ke alag hisse lage hue hain. Yahan se yeh percentages badal sakte hain. Sab hisse mil kar 100% hone chahiye.' },
  'work.project.sharesDefault': { title: 'Use company default', text: 'Is se is project ke alag hisse hat jate hain aur company ke usual percentages wapas lag jate hain. Jab is project ki koi khaas deal na rahe, tab isay dabayein.' },

  // Project stages (Change stage)
  'work.stage.lead': { title: 'Lead', text: 'Kisi ne kaam ke bare mein poocha hai, lekin abhi koi proposal ya qeemat nahi bheji. Naye pooch-taach wale kaam ko yahan rakhein.' },
  'work.stage.proposal': { title: 'Proposal sent', text: 'Client ko qeemat ya proposal bhej diya gaya hai aur jawab ka intezar hai. Proposal bhejte hi project ko is stage par le aayein.' },
  'work.stage.negotiation': { title: 'Negotiating', text: 'Client ke saath qeemat aur kaam ki had (scope) par baat chal rahi hai. Deal pakki hone tak project yahan rakhein.' },
  'work.stage.planned': { title: 'Planned', text: 'Deal pakki ho gayi hai aur kaam jald shuru hoga. Advance mil jaye ya shuru karne ki tareekh tay ho jaye to yeh stage chunein.' },
  'work.stage.active': { title: 'In progress', text: 'Is project par abhi kaam ho raha hai. Jab tak banana jari ho, project isi stage mein rakhein.' },
  'work.stage.on_hold': { title: 'On hold', text: 'Kaam kuch der ke liye ruka hua hai, jaise client ke jawab ya payment ka intezar ho. Kaam dobara shuru ho to In progress chun lein.' },
  'work.stage.delivered': { title: 'Delivered', text: 'Kaam mukammal ho kar client ko de diya gaya hai. Koi payment baqi ho to usay bhi lena yaad rakhein.' },
  'work.stage.maintenance': { title: 'Maintenance', text: 'Kaam deliver ho chuka hai aur ab hum is ki dekh bhaal (support) karte hain. Mahana ya salana support wale projects yahan rakhein.' },
  'work.stage.closed': { title: 'Closed', text: 'Project poora khatam ho gaya, na kaam baqi hai na payment. Mukammal projects ko aakhir mein yahan band kar dein.' },
  'work.stage.lost': { title: 'Lost', text: 'Client ne kaam nahi diya ya deal nahi bani. Project delete karne ke bajaye Lost chunein, taake hisaab rahe ke kitni deals haath se gayin.' },

  // Clients
  'work.clients.new': { title: 'New client', text: 'Is se naya client banta hai: naam, business, phone aur shehar. Har client ke projects, payments aur baat cheet ek jagah rehti hai. Naya client mile to pehle yahan add karein.' },
  'work.client.edit': { title: 'Edit client', text: 'Is se client ka naam, phone, email, shehar aur notes badal sakte hain. Client ka number ya pata badal jaye to yahan theek kar dein.' },
  'work.client.call': { title: 'Call', text: 'Is se client ka number phone par seedha milta hai. Kaam ya payment ke bare mein baat karni ho to yahan se call karein.' },
  'work.client.whatsapp': { title: 'WhatsApp', text: 'Is se client ki WhatsApp chat khul jati hai, number save kiye baghair. Chhoti baat, file ya payment ka reminder bhejna ho to yeh sab se asaan hai.' },
  'work.client.email': { title: 'Email', text: 'Is se aap ki email app client ke address ke saath khulti hai. Proposal, invoice ya lambi baat likh kar bhejni ho to yahan se bhejein.' },
  'work.client.newProject': { title: 'New project', text: 'Is se is client ke liye naya project banta hai, client pehle se chuna hota hai. Jab yeh client naya kaam de, yahan se add karein.' },

  // Products and services
  'work.products.new': { title: 'New product', text: 'Woh cheez add karein jo aap baar baar bechte hain, jaise POS system ya website package. Phir projects ko is product se jor sakte hain. Is se pata chalta hai ke kaunsa product sab se zyada kamata hai.' },
}

export default texts
