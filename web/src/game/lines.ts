/** What people say, in spoken Sinhala, and what it means in English. Some words only men use on the street. */
export type Line = readonly [si: string, en: string, only?: 'man']
/** The player says one thing, and somebody answers. */
export type Exchange = readonly [ask: Line, answer: Line]

export const lines = {
  /** Jumped out of the way of a vehicle. */
  dodge: [['අඩෝ! ඇස් පේන්නේ නැද්ද?', 'Hey! Can’t you see?', 'man'], ['බලාගෙන යනවා!', 'Watch where you’re going!'], ['අයියෝ! පිස්සුද?', 'Ayyo! Are you crazy?'], ['අම්මෝ! යන්තම් බේරුණා!', 'Oh my! That was close!']],
  hurt: [['අයියෝ! රිදුණා!', 'Ow! That hurt!'], ['ඇයි මේ? මං මොනවද කළේ?', 'Why? What did I do?'], ['අම්මෝ!', 'Oh, mother!']],
  fight: [['වරෙන් බලන්න!', 'Come on then!', 'man'], ['උඹට මං පෙන්නන්නම්!', 'I’ll show you!']],
  flee: [['දුවන්න! දුවන්න!', 'Run! Run!'], ['කවුරුහරි උදව් කරන්න!', 'Somebody help!'], ['අනේ, මාව බේරගන්න!', 'Please, save me!']],
  cower: [['අනේ, වෙඩි තියන්න එපා!', 'Please don’t shoot!'], ['බුදු අම්මෝ!', 'Oh, dear mother!']],
  yield: [['සල්ලි ගන්න, මට මොකුත් කරන්න එපා!', 'Take the money, don’t hurt me!'], ['අනේ, වෙඩි තියන්න එපා!', 'Please don’t shoot!']],
  call: [['හලෝ, පොලිසියද? ඉක්මනට එන්න!', 'Hello, police? Come quickly!'], ['හලෝ, 119 ද? මෙතන ප්‍රශ්නයක්!', 'Hello, is that 119? There’s trouble here!']],
  /** Thrown out of their vehicle. */
  jacked: [['ඒයි! ඒ මගේ වාහනේ!', 'Hey! That’s my vehicle!'], ['හොරා! හොරා!', 'Thief! Thief!'], ['මගේ වාහනේ දීපන්!', 'Give me back my vehicle!', 'man']],
  /** Got out after a crash. */
  crash: [['බලලා එලවනවා බං!', 'Look where you’re driving, man!', 'man'], ['මේකට කවුද ගෙවන්නේ?', 'Who’s going to pay for this?'], ['අයියෝ, මගේ වාහනේ!', 'Ayyo, my vehicle!']],
  halt: [['නවතිනවා! පොලිසිය!', 'Stop! Police!'], ['දුවන්න එපා!', 'Don’t run!'], ['එතනම ඉන්නවා!', 'Stay right there!']],
  /** Waits for a tuk-tuk. */
  hail: [['ත්‍රීවීල්! මෙහෙට!', 'Three-wheeler! Over here!'], ['මල්ලි, හයර් එකක් යමුද?', 'Brother, can you take a hire?']],
  jolt: [['අයියෝ! හෙමින්, හෙමින්!', 'Ayyo! Slowly, slowly!'], ['අපිව මරන්නද හදන්නේ?', 'Are you trying to kill us?'], ['බස් එකේ ගියා නම් හොඳයි.', 'I should have taken the bus.']],
  thanks: [['බොහොම ස්තූතියි!', 'Thank you very much!'], ['හොඳට එලෙව්වා. ස්තූතියි!', 'You drove well. Thank you!']],
  late: [['හරි හිමින්නේ ආවේ.', 'That was very slow.'], ['මට දැන් පරක්කුයි!', 'Now I’m late!']],
  bail: [['පොලිසිය! මං මෙතනින් බහිනවා!', 'Police! I’m getting off here!']],
  /** Sells something from a cart, by what it is. */
  kottu: [['චීස් කොත්තු එකක්ද? දැන්ම හදන්නම්!', 'A cheese kottu? Coming right up!'], ['රස්නෙ පිටින්ම කන්න!', 'Eat it while it’s hot!']],
  thambili: [['හොඳට සීතලයි, බොන්න!', 'Nice and cool, drink up!'], ['තැඹිලි එකක් බිව්වම මහන්සිය යනවා!', 'A king coconut takes the tiredness away!']],
  isso: [['උණු උණු ඉස්සෝ වඩේ!', 'Hot, hot isso vade!'], ['ලුණු මිරිස් එක්කම දෙන්නද?', 'Shall I add some lunu miris?']],
  /** To a dog. */
  dog: [['හොඳ බල්ලා!', 'Good dog!'], ['මෙහෙ වරෙන්, පුතා!', 'Come here, little one!']],
  /** The first drops. */
  rain: [['වැස්ස පටන් ගත්තා!', 'It’s started to rain!'], ['අයියෝ, මං තෙමෙනවා!', 'Ayyo, I’m getting wet!'], ['කුඩයක් ගෙනාවා නම් හොඳයි.', 'I should have brought an umbrella.']],
  /** Has already had a chat. */
  busy: [['මට දැන් යන්න ඕනේ. පස්සේ කතා කරමු!', 'I have to go now. Let’s talk later!'], ['හරි හරි, පස්සේ හම්බවෙමු.', 'Okay okay, see you later.']],
} satisfies Record<string, Line[]>
export type Topic = keyof typeof lines

export const chats: Exchange[] = [
  [['කොහොමද?', 'How are you?'], ['හොඳින් ඉන්නවා. ඔයාට කොහොමද?', 'I’m well. How are you?']],
  [['අද හරි රස්නෙයි නේද?', 'Very hot today, isn’t it?'], ['අයියෝ ඔව්. තැඹිලි එකක් බොන්න ඕනේ.', 'Ayyo, yes. I need a king coconut.']],
  [['බස් එක ගියාද?', 'Has the bus gone?'], ['තාම නෑ. විනාඩි විස්සක් විතර බලාගෙන ඉන්නවා.', 'Not yet. I’ve been waiting about twenty minutes.']],
  [['මේ පාරේ හැමදාම ට්‍රැෆික්ද?', 'Is there traffic here every day?'], ['හැමදාම! පයින් යන එක ඉක්මන්.', 'Every day! It’s quicker to walk.']],
  [['බත් කෑවද?', 'Have you eaten?'], ['තාම නෑ. දැන් කන්න යන්නේ.', 'Not yet. I’m going to eat now.']],
  [['ඊයේ මැච් එක බැලුවද?', 'Did you watch the match yesterday?'], ['බැලුවා! අන්තිම ඕවර් එක නම් පිස්සු!', 'I did! The last over was crazy!']],
  [['අද වහියිද?', 'Will it rain today?'], ['හවසට වහියි වගේ. මං කුඩයක් ගෙනාවෙත් නෑ.', 'Looks like it, this evening. I didn’t even bring an umbrella.']],
  [['කොහෙද මේ යන්නේ?', 'Where are you off to?'], ['වැඩට. අදත් පරක්කුයි!', 'To work. Late again today!']],
]
/** With somebody who waits for a bus. */
export const halts: Exchange[] = [
  [['බස් එකක් ආවද?', 'Has a bus come yet?'], ['තාම නෑ. පැය බාගයක් ඉඳන් බලන් ඉන්නවා!', 'Not yet. I’ve been waiting for half an hour!']],
  [['මේ බස් එක පිටකොටුවට යනවද?', 'Does this bus go to Pettah?'], ['ඔව්, හැබැයි හරියට සෙනඟ!', 'Yes, but it’s really crowded!']],
  [['බස් එක පරක්කුයි නේද?', 'The bus is late, isn’t it?'], ['හැමදාම එහෙම තමයි. ත්‍රීවීල් එකක යමු!', 'It always is. Let’s take a three-wheeler!']],
]
/** While it rains. */
export const showers: Exchange[] = [
  [['මොන වැස්සක්ද මේ!', 'What a downpour!'], ['ඔව්! තව ටිකකින් පාරවලුත් යට වෙයි.', 'Yes! Soon the roads will flood too.']],
  [['වැස්ස අඩු වෙයිද?', 'Will the rain ease off?'], ['තව පැය බාගයක් යයි. බස් හෝල්ට් එකට දුවමු!', 'Give it half an hour. Let’s run to the bus halt!']],
]
/** What people have to say about where they are, by the names in places.ts. */
const ask: Line = ['මේ පැත්තේ මොනවද විශේෂ?', 'What’s special around here?']
export const local: Record<string, Exchange[]> = {
  'Galle Face': [[ask, ['හවසට ඇවිත් ඉස්සෝ වඩේ එකක් කන්න!', 'Come in the evening and have an isso vade!']]],
  'Fort': [[['කෝච්චිය ආවද?', 'Has the train come?'], ['අදත් පරක්කුයි. මොනවා කරන්නද!', 'Late again today. What can you do!']]],
  'Pettah': [[['මෙහේ බඩු ලාබද?', 'Are things cheap here?'], ['ලාබයි. ඒත් කේවල් කරන්න ඕනේ!', 'They are. But you have to bargain!']]],
  'Lotus Tower': [[['නෙළුම් කුළුණට නැග්ගද?', 'Have you been up the Lotus Tower?'], ['ඔව්! උඩ ඉඳන් මුළු කොළඹම පේනවා.', 'Yes! You can see all of Colombo from the top.']]],
  'Beira Lake': [[ask, ['වැවේ බෝට්ටු පදින්න පුළුවන්.', 'You can go boating on the lake.']]],
  'Viharamahadevi Park': [[ask, ['ළමයිව එක්කන් එන්න හොඳම පාර්ක් එක!', 'The best park to bring the children to!']]],
  'Cinnamon Gardens': [[ask, ['ගස් සෙවණ නිසා හරි සනීපයි. ඒත් ඉඩම් මිල අහන්න එපා!', 'It’s lovely in the shade of the trees. But don’t ask about land prices!']]],
  'Independence Square': [[ask, ['හවසට ඇවිදින්න හොඳම තැන මේක!', 'This is the best place for an evening walk!']]],
  'Colombo University': [[['ලෙක්චර්ස් ඉවරද?', 'Are lectures over?'], ['නෑ, කට් කරලා ආවේ. කාටවත් කියන්න එපා!', 'No, I skipped them. Don’t tell anyone!']]],
  'Bambalapitiya': [[ask, ['මැජෙස්ටික් සිටි එකට ගිහින් ෆිල්ම් එකක් බලන්න.', 'Go to Majestic City and watch a film.']]],
  'Marine Drive': [[ask, ['මුහුදු හුළඟ. හරිම සනීපයි!', 'The sea breeze. It feels lovely!']]],
}

/** What a passenger asks for. `$` is where to, already in the right case. */
export const rides: Line[] = [['$ යමුද?', 'Shall we go to $?'], ['$ යන්න පුළුවන්ද?', 'Can you go to $?'], ['මට පරක්කුයි! ඉක්මනට $ යමු.', 'I’m late! Quickly, to $.']]
/** Each destination has its own way of being asked for. */
export const hire = (stop: number, to: string, name: string): Line => { const [si, en] = rides[stop % rides.length]; return [si.replace('$', to), en.replace('$', name)] }
