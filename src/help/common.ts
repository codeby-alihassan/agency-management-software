import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // Page header and side menu
  'common.back': { title: 'Back', text: 'Yeh arrow aapko pichle page par wapas le jata hai. Kisi project, entry ya meeting ki detail dekhne ke baad list par wapas jaana ho to isay dabayein.' },
  'common.menu': { title: 'Open menu', text: 'Phone par is button se side menu khulta hai. Is mein sections (Work, Money, Ideas, Plans waghera) aur un ke pages ki list hoti hai. Kisi aur page par jaana ho to isay dabayein, ya screen ke left kinare se ungli right taraf swipe karein.' },
  'common.new': { title: 'New', text: 'Is green + se "Add something" menu khulta hai. Yahan se sale, kharcha, voice ya likha hua idea, task, project, meeting ya client, kuch bhi jaldi add kar sakte hain. Kuch naya likhna ho aur samajh na aaye ke kahan se, to yahan se shuru karein. Computer par N dabane se bhi yeh menu khulta hai.' },
  'common.search': { title: 'Search', text: 'Is se search khulti hai jo poori app mein dhoondhti hai: entries, projects, clients, ideas, tasks, meetings, decisions aur documents. Voice notes mein boli gayi baat bhi mil jati hai, aur kisi page ka naam likh kar seedha wahan ja sakte hain. Kuch yaad na ho ke kahan hai to yahan likh dein. Computer par Ctrl+K ya / dabane se bhi search khulti hai.' },
  'common.collapse': { title: 'Hide the menu list', text: 'Is se computer par pages ki list chhup jati hai aur left mein sirf sections ke icons reh jate hain. Is tarah page ko zyada jagah milti hai, jaise bari report dekhte waqt. List wapas lane ke liye neeche wala button dabayein, ya usi section ka icon dobara dabayein.' },
  'common.owner': { title: 'Owner', text: 'Yahan batayein ke yeh kaam kaun sa owner kar raha hai. History aur notification mein usi ka naam aata hai. App aap ka chuna hua naam is phone par yaad rakhti hai, is liye har dafa chunne ki zaroorat nahi.' },
  'common.expand': { title: 'Show the menu list', text: 'Is se pages ki woh list wapas khul jati hai jo aap ne chhupai thi. List mein is section ke saare pages aur un ke hisse nazar aate hain. Kisi aur page par jaana ho to isay dabayein.' },

  // The + at the top of each section's list
  'common.new.task': { title: 'New task', text: 'Is + se naya task banta hai. Kaam kya hai, kis ke zimme hai aur kab tak karna hai, likh dein. Koi kaam yaad aaye ya kisi ko kaam dena ho, to foran yahan se add karein taake bhool na jaye.' },
  'common.new.txn': { title: 'New money entry', text: 'Is + se nayi money entry banti hai. Pehle chunein ke kya hua, jaise sale, kharcha, transfer, loan ya owner advance, phir amount aur account likhein. Paise aate ya jaate hi entry kar dein, taake hisaab hamesha theek rahe.' },
  'common.new.idea': { title: 'New idea', text: 'Is + se naya idea add hota hai. Idea likh sakte hain ya bol kar voice note record kar sakte hain. Jab bhi koi khayal aaye foran yahan daal dein, taake partner bhi sun ya parh sake.' },
  'common.new.goal': { title: 'New goal', text: 'Is + se naya goal banta hai, jaise is quarter mein 10 lakh ki sales. Target aur dates likh dein. Sales, profit aur clients wale goals phir entries se khud update hote rahenge. Company ke liye koi naya target tay karna ho to yahan se shuru karein.' },
}

export default texts
