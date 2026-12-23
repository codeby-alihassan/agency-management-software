import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // Goals
  'plans.goal.new': { title: 'New goal', text: 'Is se naya goal banta hai, jaise is quarter mein 10 lakh ki sales. Target, dates aur zimmedar shakhs chunein. Sales, profit aur clients wale goals phir entries se khud update hote rehte hain.' },
  'plans.goal.update': { title: 'Update', text: 'Is se aap goal ka aaj ka number khud likhte hain. Yeh sirf un goals par hota hai jo khud update nahi hote, jaise demos ya followers. Jab bhi number badle, yahan likh kar Update dabayein taake progress theek dikhe.' },

  // Decisions
  'plans.decision.new': { title: 'New decision', text: 'Is se page ke upar wala "We decided to…" khaana khul jata hai, taake aap naya faisla likh sakein. Jab partners kisi baat par raazi hon, foran yahan likh dein. Is tarah baad mein koi uljhan nahi hoti.' },
  'plans.decision.record': { title: 'Record decision', text: 'Is se likha hua faisla aaj ki date aur aap ke naam ke saath save ho jata hai. Saare partners isay Decisions mein dekh aur search kar sakte hain. Faisla aur us ki wajah likhne ke baad isay dabayein.' },

  // Documents
  'plans.doc.new': { title: 'New document', text: 'Is se naya document banta hai: strategy, roadmap, development plan, "How we do things" ya note. Kind chunein, chahein to naam likhein, aur likhna shuru karein. Har kind ka aik tayyar dhaancha hota hai jo shuru karne mein madad karta hai.' },
  'plans.doc.edit': { title: 'Edit', text: 'Is se document likhne wala mode khulta hai. Jo aap likhte hain woh khud save hota rehta hai. Document mein kuch badalna ya jorna ho to isay dabayein.' },
  'plans.doc.done': { title: 'Done', text: 'Is se likhna khatam hota hai aur document parhne wale mode mein wapas aa jata hai. Jo likha tha woh foran save ho jata hai. Likhne ke baad dekhna ho ke document kaisa nazar aata hai, to isay dabayein.' },
}

export default texts
