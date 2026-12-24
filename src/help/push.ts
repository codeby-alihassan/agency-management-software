import type { HelpTexts } from './types'

// Help for long-press popups. Keys are the data-help values used in the app.
const texts: HelpTexts = {
  'push.on': { title: 'Turn on notifications', text: 'Is se is phone ya computer par notifications on ho jati hain. Phir company mein koi bhi tabdeeli ho to app band hone par bhi khabar aa jati hai. Phone ijazat maange to "Allow" dabayein.' },
  'push.later': { title: 'Not now', text: 'Is se yeh sawal band ho jata hai aur dobara khud nahi aata. Baad mein on karna ho to menu ke neeche ya Settings mein Notifications se kar sakte hain.' },
  'push.install': { title: 'How to turn them on', text: 'iPhone par pehle app ko Home Screen par lagana parta hai, tab notifications chalti hain. Isay dabayein to poora tareeqa khul jata hai.' },
  'push.test': { title: 'Send a test', text: 'Is se isi device par ek test notification aati hai. Yeh dekhne ke liye dabayein ke notifications theek chal rahi hain. Kuch second lag sakte hain.' },
  'push.off': { title: 'Turn off on this device', text: 'Is se sirf isi device par notifications band hoti hain. Aap ke doosre phone ya computer par aati rehti hain, aur Inbox bhi waise hi chalta hai.' },
  'push.everything': { title: 'Every change in the company', text: 'Yeh on ho to company ki har tabdeeli ki notification aati hai. Off karein to sirf aap ke liye baatein aati hain, jaise aap ko diya gaya task ya aap ko jawab.' },
  'push.own': { title: 'My own changes too', text: 'Yeh on ho to aap khud jo kaam karte hain us ki bhi notification aati hai. Off karein to sirf doosre logon ke kaam ki khabar aayegi.' },
  'push.section.work': { title: 'Work', text: 'Yeh on ho to tasks, projects, clients aur meetings ki tabdeeliyon ki notification aati hai. Zyada lagein to isay off kar dein.' },
  'push.section.money': { title: 'Money', text: 'Yeh on ho to paise ki entries, bills, loans aur profit splits ki notification aati hai. Yeh sirf unhe aati hai jinhe Money dekhne ki ijazat ho.' },
  'push.section.ideas': { title: 'Ideas', text: 'Yeh on ho to naye ideas, jawab aur voice notes ki notification aati hai.' },
  'push.section.plans': { title: 'Plans', text: 'Yeh on ho to goals, decisions aur docs ki tabdeeliyon ki notification aati hai.' },
  'push.remove': { title: 'Remove this device', text: 'Is se us device par notifications aana band ho jati hain. Purana phone ho ya jo ab aap ke paas nahi, usay yahan se hata dein.' },
}

export default texts
