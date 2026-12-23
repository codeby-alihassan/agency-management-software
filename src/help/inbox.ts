import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // For me
  'inbox.mark_all': { title: 'Mark all as read', text: 'Is se aap ki saari notifications ek saath parhi hui ho jati hain. Unread ki ginti khatam ho jati hai aur menu par laal nishaan hat jata hai. Jab aap sab dekh chuke hon aur list saaf karni ho, tab isay dabayein.' },
  'inbox.notification': { title: 'Notification', text: 'Yeh aap ke liye aayi hui ek khabar hai, jaise kisi ne aap ko task diya, jawab diya ya voice note record kiya. Isay dabane se woh cheez khul jati hai aur notification parhi hui ho jati hai. Neela nuqta matlab abhi tak nahi dekhi.' },

  // Everything that changed
  'inbox.activity': { title: 'Something that changed', text: 'Yeh company mein hui ek tabdeeli hai: kis ne kya kiya aur kab kiya, aur paisa ho to amount bhi. Isay dabane se woh entry, idea, task ya decision khul jata hai. Is list se pata chalta hai ke team mein kya ho raha hai, bina kisi se poochhe.' },
  'inbox.show_older': { title: 'Show older', text: 'Is se list mein purani tabdeeliyan bhi aa jati hain. Pehle sirf taaza 30 cheezen dikhti hain taake page jaldi khule. Pichle dinon ki koi baat dhoondhni ho to isay dabate jayein.' },
}

export default texts
