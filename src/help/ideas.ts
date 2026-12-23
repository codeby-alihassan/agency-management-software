import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  // Ideas list
  'ideas.record': { title: 'Record idea', text: 'Is se aap apna idea bol kar record karte hain. Saath hi likha hua version bhi ban jata hai, taake partner sun bhi sake aur parh bhi sake. Jab idea dimagh mein taaza ho aur likhne ka waqt na ho, tab yeh use karein.' },
  'ideas.write': { title: 'Write idea', text: 'Is se aap idea likh kar add karte hain: aik chhota sa naam aur thori si tafseel. Partner usay parh kar apni raye de sakta hai. Jab bolna mumkin na ho, jaise meeting mein ya shor wali jagah par, tab likh dein.' },
  'ideas.unheard': { title: 'Voice notes you haven’t heard', text: 'Yeh batata hai ke kitne ideas mein aise voice notes hain jo aap ne abhi tak nahi sune. Isay dabayein to sirf woh ideas nazar aate hain. Partner ka koi idea reh na jaye, is liye unhein sun kar jawab de dein.' },
  'ideas.category': { title: 'Category', text: 'Is se aap sirf aik category ke ideas dekhte hain, jaise apps ya marketing. Dabane par categories ki list khulti hai, har aik ke saath us ke ideas ki ginti. Jab ideas bohat hon aur aik hi qisam ke dhoondhne hon, tab yeh use karein.' },

  // One idea
  'ideas.edit': { title: 'Edit idea', text: 'Is se idea ka naam, tafseel, kind aur category badalte hain. Voice notes, votes aur baat cheet waisi hi rehti hai. Jab idea par soch badle ya koi ghalti theek karni ho, tab isay dabayein.' },
  'ideas.status': { title: 'Status', text: 'Yeh batata hai ke idea abhi kis haal mein hai, New se le kar Launched tak. Dabane par saare status ki list khulti hai, aur idea menu ki usi list mein chala jata hai, jaise In progress ya Parked. Jab bhi idea aage barhe, jaise research ya kaam shuru ho, status badal dein.' },
  'ideas.voice.add': { title: 'Add voice note', text: 'Is se is idea par aik naya voice note record hota hai. Aap idea ko apne alfaaz mein samjha sakte hain, ya baad mein koi nayi baat jor sakte hain. Partners ko pata chal jata hai ke sunne ke liye naya voice note aaya hai.' },
  'ideas.voice.play': { title: 'Play voice note', text: 'Is se voice note chalta hai. Sunne ke baad partner ko nazar aata hai ke aap ne sun liya. Waqt kam ho to "Read instead" daba kar likha hua version parh lein.' },
  'ideas.vote.yes': { title: 'Yes', text: 'Is se aap batate hain ke aap yeh idea karna chahte hain. Partners dekh sakte hain ke kis ne kya kaha, aur is se tay karna aasaan hota hai ke kaunsa idea pehle karein. Dobara dabane se aapka vote wapas ho jata hai.' },
  'ideas.vote.no': { title: 'Not now', text: 'Is se aap batate hain ke abhi yeh idea nahi karna chahiye. Idea delete nahi hota, sirf aapki raye sab ko nazar aati hai. Dobara dabane se aapka vote wapas ho jata hai.' },
  'ideas.score': { title: 'Score', text: 'Yahan idea ko teen cheezon par 1 se 10 tak number dete hain: Impact (business ko kitna faida), Confidence (kitna yaqeen hai ke chalega) aur Ease (banana aur bechna kitna aasaan). Teeno se ICE score banta hai, 100 mein se. Kai ideas mein se pehle kaunsa karna hai, yeh tay karne ke liye score dein.' },
  'ideas.reply.voice': { title: 'Reply with a voice note', text: 'Is se aap likhne ke bajaye bol kar jawab dete hain. Aapka voice note baat cheet mein lag jata hai aur partner ko notification jati hai. Jawab lamba ho ya likhna mushkil ho, tab yeh use karein.' },

  // New idea sheet
  'ideas.composer.write': { title: 'Write it instead', text: 'Is se recording band ho jati hai aur idea likhne ka khaana khul jata hai. Abhi tak jo record hua tha woh save nahi hota. Jab bolna mumkin na ho, jaise meeting mein ya shor wali jagah par, tab likh dein.' },
  'ideas.composer.speak': { title: 'Speak it instead', text: 'Is se likhne ke bajaye idea bol kar record karte hain. Recording foran shuru ho jati hai, aur jo aap bolte hain woh saath saath likha bhi jata hai. Idea lamba ho ya type karna mushkil ho, tab yeh use karein.' },
}

export default texts
