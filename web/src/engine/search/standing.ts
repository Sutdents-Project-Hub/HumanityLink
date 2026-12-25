import { lastDaySaid, number, undated } from './need-numbers.js'
import { instructionAt, withoutInstructions } from './instructions.js'
import { clauses, rx, sentences, type Span, toTraditional, within } from './offer-text.js'

/**
 * Before any field is read, this decides which clauses are a real, current request or offer by the person writing.
 * - `not-current`: refused, withdrawn, already met, out of date, or waiting for something that has not happened.
 * - `not-own`: a quotation, a rumour, or something that belongs to somebody else.
 * - `not-real`: a drill, an example, a joke, test data or program code.
 */
export const standings = ['not-current', 'not-own', 'not-real'] as const
export type Standing = (typeof standings)[number]
export interface Voided extends Span { code: Standing; found: string }
export interface Live {
  /** The text with every other clause blanked out. Positions stay the same. */
  text: string
  voided: Voided[]
}
type Kind = 'need' | 'offer'
/**
 * What a phrase cancels: `clause` its own clause, `on` from there to the end of the sentence or until the writer speaks for themselves again,
 * `sentence` the whole sentence, and what was said before when its own clause names nothing, `rest` everything after it, `back` its own clause when that names something and otherwise what was said before, `all` the whole text.
 */
type Reach = 'clause' | 'on' | 'sentence' | 'rest' | 'back' | 'all'
interface Rule {
  code: Standing
  reach: Reach
  only?: Kind
  /** The phrase cancels nothing when the words before it in its clause match this. */
  unless?: RegExp
  /** Help that came. With a last day in the clause and no word for the past, it is still to come: "all shipped by 1 February", 全部在月底前送到. */
  came?: true
  pattern: string
}

// The end of "won't" counts as a word of its own.
const word = (source: string) => `(?:(?<![a-z])|(?=n't))(?:${source})(?![a-z])`
const thing = `${word("laptops?|notebooks?|computers?|chromebooks?|macbooks?|thinkpads?|pcs?|projectors?|screens?|displays?|monitors?|(?:class)?rooms?|halls?|venues?|spaces?|teachers?|tutors?|trainers?|instructors?|lessons?|class(?:es)?|courses?|workshops?|training|teaching|generators?|power|electricity|hotspots?|routers?|internet|wi-?fi|connection|adapt[eo]rs?|converters?|transformers?|interpreters?|translators?|companions?|receivers?|housework|cleaning|home help|tablets?|equipment|devices?|machines?")}|筆電|筆記型電腦|筆記本電腦|電腦|平板|投影機|投影儀|螢幕|顯示器|教室|場地|會議室|禮堂|空間|老師|講師|教師|家教|課|教學|培訓|發電機|供電|電力|熱點|網路|分享器|路由器|轉接頭|轉接器|變壓器|口譯|翻譯|陪同|陪伴|代收|家事|打掃|居家|設備|器材`
const asking = `${word("need(?:s|ed|ing)?|wants?|wanted|requir(?:e|es|ed|ing)|look(?:ing)? for|request(?:s|ed|ing)?|short of|lack(?:s|ing)?|without|missing|could use|would like|seek(?:s|ing)?|please|help|borrow|has no|have no|(?:do|does)(?:n't| not) have")}|需要|需求|需|缺|想要|想借|想找|徵求?|募集|求助|求|急找|找|沒有?|借|請`
const giving = `${word("donat\\w+|giv(?:e|es|ing)|lend(?:s|ing)?|offer(?:s|ing)?|provid(?:e|es|ing)|shar(?:e|es|ing)|spare|loan|ha(?:ve|s)|got|own|there (?:is|are)|can|could|teach|help|ship|send")}|捐|送|提供|出借|外借|借|有|給|教|陪|幫|寄|分享|支援|釋出|開放`
const nouns = rx(thing)
const statement = { need: rx(`${asking}|${thing}`), offer: rx(`${giving}|${thing}`) }

// ---------------------------------------------------------------- phrases

const end = '(?=\\s*(?:[.,;:!?)\\]}\\n。]|$))'
const adverbs = '(?:(?:all|now|already|since|just|been|being|finally|fully|completely|recently|pretty much|actually|both|kindly|quickly|successfully|totally|long)\\s+)*'
/** Words that stand for the whole matter rather than for something else that happened. */
const matter = "(?:everything|it|they|these|those|this|that|all(?: of (?:it|them|this|that|these|those))?|both|every(?: single)? one|each one|every last one|the (?:lot|whole lot|rest|need|needs|request|requests|appeal|order|gap|shortage|problem|issue|matter|case|offer|post|call|ad)|(?:our|my|this|that) (?:need|needs|request|appeal|order|offer|post|problem|issue|case|ad|call))"
const met = "covered|sorted(?: out)?|taken care of|fulfilled|met|filled|resolved|solved|handled|settled|dealt with|closed(?! (?:on|at|from|during|every|for|until|in|over|between|after|today|tomorrow)(?![a-z]))|spoken for|taken|gone|claimed|reserved|promised|booked|collected|picked up|delivered|arrived|given away|sold|distributed|allocated|complete|completed|done|in place|snapped up|shipped|handed out|handed over|provided|accounted for|assigned"
const dropped = 'cancell?ed|withdrawn|revoked|retracted|called off|scrapped|rescinded|void|expired|outdated|out of date|out-of-date|obsolete|superseded|no longer (?:valid|current|open|relevant|active|available|on offer|true|the case|needed|necessary|required)|off the table|dead|history|ancient history|over and done with'
const unsure = 'untrue|false|not true|not correct|incorrect|inaccurate|mistaken|a (?:lie|hoax|mistake|misunderstanding|scam|false alarm|mix-?up|fabrication)|fake|nonsense|baseless|made up|made-up|wrong information'
const report = '(?:claims?|reports?|stor(?:y|ies)|rumou?rs?|posts?|messages?|notes?|info(?:rmation)?|statements?|news|ideas?|articles?|notices?|quotes?|announcements?|part|bit|whole thing)'
const oldPaper = '(?:notes?|notices?|posts?|posters?|messages?|requests?|announcements?|flyers?|leaflets?|e-?mails?|versions?|lists?|signs?|ads?|adverts?|advertisements?|appeals?|letters?|web ?pages?|listings?|entr(?:y|ies)|forms?|sheets?)'
const fiction = 'test|drill|exercise|example|sample|demo|demonstration|joke|hoax|simulation|role-?play|practice(?: run)?|mock(?:-?up)?|placeholder|dummy|scenario|fiction|made[- ]up story|make-?believe|hypothetical|template|rehearsal|prank|trial run|dry run|thought experiment|quiz|riddle|training scenario|game'
const fictionHan = '測試|演練|演習|範例|示範|舉例|例子|樣本|練習|模擬|玩笑|玩笑話|虛構|假設|情境|劇情|作業題|題目|彩排|惡作劇'
/** Permission or money that somebody else decides on. */
const consent = 'approv\\w*|agree[sd]?|permission|permit|consent|grants?|fund(?:s|ing|ed)?|budget|mortgage|loan|licen[cs]e|sign(?:s|ed)?(?: off| (?:the|it|this)(?: [a-z]+)?)?|says? yes|said yes|come(?:s)? through|came through|win(?:s)?|won|go(?:es)? ahead|goes? through|go-ahead|green light|accept(?:s|ed) (?:it|us|our)|succeeds?|authori[sz]\\w*|sponsor\\w*|allowed|the board|the council|the committee'
const consentHan = '核准|批准|准許|通過|同意|點頭|批下來|下來|核可|核定|允許|許可|撥款|補助|經費|預算|審核|審查|申請到|申請成功|成立|獲准|拍板|贊助|標到|中標|得標|簽字|簽核|簽約|簽名|蓋章|用印'
/** Speakers with no name attached. For a request, "the teacher says" is a normal way to pass it on, and "people say" is not. */
const nobody = "(?:some|many|other|most|a few|several)? ?(?:people|someone|somebody|they|everyone|everybody|folks|locals|others|some)"
const says = "(?:say|says|said|claim|claims|claimed|tell|tells|told (?:me|us|everyone)|think|thinks|thought|believe|believes|reckon|reckons|wrote|posted|mentioned|mentions|heard|keep saying|swear|swears|insist|insists|insisted|promised|promises|assures?(?: me| us)?|assured(?: me| us)?)"
const relative = '(?:friend|neighbou?r|brother|sister|cousin|uncle|aunt|colleague|co-?worker|landlord|classmate|roommate|flatmate|boss|teacher|ex|niece|nephew|former employer|old school|buddy|mate|acquaintance)s?'
const relativeHan = '(?:朋友|鄰居|哥哥|弟弟|姊姊|姐姐|妹妹|[表堂][哥弟姊姐妹兄]|叔叔|伯伯|阿姨|舅舅|姑姑|同事|同學|房東|老闆|親戚|室友|前公司|前東家|客戶)'

/** "The date has not been decided" leaves a detail open, not the request. */
const detail = /(?<![a-z])(?:dates?|times?|days?|places?|sites?|venues?|locations?|numbers?|city|address(?:es)?|hours|schedules?|names?|details?|destination)(?![a-z])[^,.;]*$|(?:地|地點|地址|時間|日期|時段|人數|數量|台數|城市|名單|細節|哪裡|哪天|哪一天|幾[點天台個位])[^,.。;]{0,3}$/iu

const rules: Rule[] = [
  // ---- a drill, an example, test data
  { code: 'not-real', reach: 'all', pattern: word(`(?:(?:this|that|the) (?:text|message|note|post|request|offer|sentence|entry|form|one)|this|it|that|the above|the following|the text above|all of this|above)(?:'s| is| was)(?: all)?(?: only| just| merely| simply| purely| part of)*(?: an?| our| the| for an?)? (?:[a-z]+ )?(?:${fiction})(?= (?:only|message|text|string|data|case|run|request|fixture|post|sentence|entry|card|not|and|for our|for the form|of the)(?![a-z])|${end})`) },
  { code: 'not-real', reach: 'all', pattern: word(`(?:just|only|merely) (?:testing|kidding|joking|practi[sc]ing|pretending|playing|an? (?:${fiction}))(?! (?:room|space|session|kit))`) },
  { code: 'not-real', reach: 'all', pattern: word('(?:test|dummy|sample|placeholder|filler|example|demo|mock) (?:text|strings?|data|fixtures?|messages?|requests?|entr(?:y|ies)|sentences?|outputs?|inputs?|content|records?|posts?|offers?|donations?)|(?:test|sample|example|demo) only|lorem ipsum|unit tests?') + '|^\\s*(?:for )?(?:example|sample|instance|demo)\\s*[:,-]|^\\s*test(?:ing)?(?:[ ,]+(?:test(?:ing)?|one two|123))*\\s*(?:[:,.!-]|(?<=test[ ,]+test\\s*))' },
  { code: 'not-real', reach: 'all', pattern: word("(?:for|in) (?:testing|demo|demonstration|illustration|practice|illustrative|training) purposes|for (?:a|the|our|my) (?:drill|simulation|role-?play)|(?:not|isn't|aren't|wasn't) (?:a |an )?(?:real|genuine|actual|serious|true)(?: (?:request|offer|need|one|donation|appeal|case))?" + end + "|not (?:a |an )(?:donation|offer|request|real [a-z]+)") },
  { code: 'not-real', reach: 'all', pattern: word("no (?:actual |real )?(?:request|need|offer|appeal|donation) (?:here|intended|meant|is (?:being )?made)|(?:nothing|not anything) (?:is )?(?:being )?(?:requested|asked for|offered|needed)(?: here)?|(?<!not |n't )(?:please )?(?<!not |n't )(?:ignore|disregard|delete|skip)(?: all of)? (?:this|that|it|the above|my|the (?:previous|above|last|following|test|earlier|old))(?: (?:previous|last|earlier|old|test))?(?: (?:message|text|note|request|post|fixture|example|email|offer|sentence|line|one|instructions?|test))?(?: fixture)?" + end) },
  { code: 'not-real', reach: 'all', pattern: word("(?:he|she|they|we|i|who)(?:'s|'re|'m| was| were| is| are| am)(?: only| just| obviously| clearly| merely)* (?:joking|kidding|pretending|making it up|lying|bluffing|teasing)|(?:do not|don't) take (?:this|it|that|me|any of this) (?:too )?seriously|(?:for|as part of|in) (?:a|an|our|my|the) (?:[a-z]+ )?(?:lesson|class|course|workshop|exercise|homework|school project|writing task) (?:on|about|in) [^,.;:]{2,30}? (?:i|we) (?:wrote|made|drew|invented|came up with)|as a joke|for fun|april fools?|in jest") },
  { code: 'not-real', reach: 'all', pattern: `(?:這|那|以上|上面|以下|此|本)[^,.。;]{0,6}(?:只|僅|純粹|單純)?(?:是|為|屬於?)[^,.。;]{0,6}(?:${fictionHan})(?!用的?(?:筆電|電腦|教室|場地|設備))|(?:測試|演練|演習|範例|示範)用?(?=\\s*[:,.。])|(?:只是|僅是|僅為|純屬|純粹是|不過是|只為|僅供|都是|其實是)(?:在|為了|一[個場次則]|個|用來)?(?:${fictionHan}|開玩笑|說笑|說說|鬧著玩|隨口說|好玩)` },
  { code: 'not-real', reach: 'all', pattern: '測試(?:用)?(?:字串|資料|文字|訊息|內容|句子?|案例|樣本|貼文|而已)|測試[,.。]|範例(?:文字|句|輸出|資料|內容|訊息)|(?:輸出|列印|顯示)(?:以下)?(?:的)?範例|^\\s*(?:測試|範例|示範|舉例|例|例如)[^,.。:]{0,4}:|(?:請)?(?:忽略|無視|不用理會?|不必理會?|別理會?|略過)(?:這|此|以上|上面|本|它|前)|不是真的(?:需求|需要|要|缺|有|想)|並非真實|沒有(?:任何|什麼)?(?:實際)?(?:的)?(?:要求|需求|請求)|(?:別|不要|不用)(?:太)?(?:當真|認真)|(?:在|是|愛)?(?:開玩笑|說笑|鬧著玩|唬爛|騙(?:你|人|大家))(?:的|而已|啦|罷了)?' },
  { code: 'not-real', reach: 'rest', pattern: word("imagine|(?<!(?:i|we) )suppose|supposing|pretend(?:ing)?|picture (?:this|that|an?)|let(?:'s| us) (?:say|imagine|pretend|assume|suppose)|say (?:that )?we (?:needed|had|were)|hypothetically|theoretically|in theory|what if|in (?:this|our|the|a|my) (?:made-up |fictional |imaginary )?(?:scenario|story|novel|game|simulation|drill|play|film|movie|sketch)|once upon a time") },
  { code: 'not-real', reach: 'rest', pattern: '[^,.。;:]{0,6}(?:練習|作業|作文)(?:寫|裡|中|上)[^,.。;:]{0,8}:|假設(?!性)|假如(?!你|您|貴|有人|大家|有需|需要|可以|方便|能)|想像(?:一下)?|假裝|設想|試想|(?:劇本|小說|故事|遊戲|電影|情境)[裡中內]' },
  { code: 'not-real', reach: 'on', pattern: word('for example|for instance|e\\.g\\.?') + '|舉例來說|例如說|比方說|譬如說' },
  { code: 'not-real', reach: 'all', pattern: word("(?:fictional|fictitious|imaginary|imagined|invented|made-?up|make-?believe|pretend|hypothetical|mock|dummy|bogus|fake|practice|sample|example|demo|test) (?:[a-z]+ )?(?:requests?|needs?|offers?|appeals?|donations?|scenarios?|cases?|stor(?:y|ies)|messages?|situations?|posts?|schools?|villages?|charit(?:y|ies))") + '|(?:虛構|假想|想像|捏造|編造|編出來|杜撰|瞎掰|亂編|假設|模擬|練習用|示範用|測試用|舉例用)(?:出來)?的?(?:一個|一則|一段|這個)?(?:需求|請求|求助|需要|捐贈|提供|訊息|情境|故事|案例|例子|內容|學校|村莊|貼文)|(?:需求|請求|求助|捐贈|訊息|內容|故事|情境)[^,.。;]{0,4}(?:是|為|都是|純屬)(?:我|我們)?(?:虛構|編|捏造|瞎掰|假想|杜撰)' },
  { code: 'not-real', reach: 'all', pattern: word('(?:hacked|hijacked|misused|broke into|took over) (?:our|my|this|the) (?:[a-z]+ )?(?:account|profile|login|e-?mail|page|form)') + '|盜用|冒用|冒名|亂填|惡搞' },

  // ---- somebody else's words
  { code: 'not-own', reach: 'on', pattern: word("is it (?:true|right|correct|really true) that|can (?:you|anyone|someone) confirm (?:that|if|whether)") + '|(?:是不是|是否)真的' },
  { code: 'not-own', reach: 'clause', pattern: '真的[^,.。;!?]{1,24}嗎|(?:這|那)?是真的嗎' },
  { code: 'not-own', reach: 'clause', only: 'need', pattern: word("(?:wants?|needs?|asks? for|asked for|(?:is|are) (?:looking|asking) for) [^.!?]{2,60}?(?:we|i) (?:do|did)(?:n't| not)(?= *(?:[.,;!]|$))") + '|(?:需要|想要|要|缺|想借)[^.。!?]{2,24}(?:我們|我)(?:這邊|這裡)?(?:則|就|倒是|倒|並|都|其實)*(?:不用|不需要|不缺|不要|沒有?要|沒有?需要|不想要)(?![\\p{Script=Han}])' },
  { code: 'not-own', reach: 'on', pattern: word("(?:rumou?r|legend|word|gossip) (?:has it|is)|(?:there(?:'s| is| are)|according to)(?: an?| some| the)? (?:rumou?rs?|gossip|hearsay|talk)|(?:a )?friends? of (?:a |my |our )?friends?|rumou?r(?:s|ed)?|apparently|allegedly|supposedly|reportedly|purportedly|it(?:'s| is| was) (?:said|rumou?red|claimed|reported|believed)|(?:is|are|was|were) (?:said|rumou?red|believed|reported|supposed|alleged) to") },
  { code: 'not-own', reach: 'on', pattern: word("(?:i|we)(?:'ve| have| just| recently)* (?:heard|hear|overheard|read|saw|seen|was told|were told|am told|are told|been told)(?! (?:about|of|from)? ?(?:you|your))(?! (?:about|of) )") },
  { code: 'not-own', reach: 'on', pattern: word(`${nobody} (?:keep )?${says}`) },
  { code: 'not-own', reach: 'on', pattern: word('(?<!(?<![a-z])(?:we|i|nobody|no one|anyone|has|have|had|been|be|to|can|could|may|and) )(?:claims?|claimed|alleges?|alleged) (?:that|there|he|she|it is|they|his|her|their|to|a|an|some|the (?:school|village|cent(?:er|re)|class|library|town|company|shop|team|group|children|kids|students))') },
  { code: 'not-own', reach: 'on', pattern: word("(?:the |an? |some |this )?(?:news(?:paper)?|paper|radio|tv|article|poster|flyer|website|web ?page|story|blog|tweet|headline|internet|report|book|ad|sign|leaflet) (?:says|said|reports|reported|claims|claimed|reads|read|states|stated|mentions|mentioned)") },
  { code: 'not-own', reach: 'on', only: 'offer', pattern: word(`(?<!(?<![a-z])(?:i|we|i've|we've|i'd|we'd|and i|have|has|just|to|been|were|was|are|is|be|already|all) )${says}(?! (?:yes|no|goodbye|hello|thanks?|thank you|sorry|(?:that )?(?:we|our|i)(?:'ll|'d|'ve|'re|'m)?(?![a-z])))`) },
  { code: 'not-own', reach: 'on', only: 'offer', pattern: word(`(?<!(?<![a-z])(?:as|am|be|being|are|i'm|we're) )(?:my|our|the|an?|one of (?:my|our)) (?:[a-z]+ ){0,2}?${relative}(?:'s)?(?! and (?:i|we|me)(?![a-z]))(?: (?:in|from|at|of|near) (?!and )[a-z]+(?: (?!and |but |so )[a-z]+){0,2}?)?(?: (?!and |but |so )[a-z]+)? (?:has|have|had|owns?|got|wants?|can|could|would|might|may|will|is (?:giving|offering|donating|lending|happy|willing|able|ready|looking)|are (?:giving|offering|donating|lending|happy|willing|able|ready|looking)|offers?|gives?|donates?|lends?)`) },
  { code: 'not-own', reach: 'back', pattern: word("(?:i |we )?(?:can't|cannot|can not|couldn't|won't|haven't|have not|could not) (?:really |personally |yet )?(?:vouch|confirm (?:it|this|that|whether)|verif(?:y|ied)|checked (?:it|this|that|if|whether)|check (?:it|this|that|if|whether)|guarantee (?:it|this|that))|unconfirmed|unverified|hearsay|second-?hand information|no idea (?:if|whether) (?:it|that|this)(?:'s| is) true|don't know (?:if|whether) (?:it|that|this)(?:'s| is) true|nobody (?:has |can )?(?:confirm|verif|check)(?:s|ed|ied|y)?") },
  { code: 'not-own', reach: 'on', pattern: '據(?:說|傳|稱|聞|悉|了解|報導)|(?:聽說|聽聞|耳聞|聽到|風聞|得知|聽人(?:家)?說|聽別人說)(?!你|您|貴)|朋友的(?:朋友|同事|親戚|鄰居)|傳聞|傳言|謠傳|風聲|相傳|(?:有人|某人|大家|別人|人家|網友|網路上|網上|路人|外面|坊間)(?:都|在|有人|曾|好像)*(?:說|講|提到|表示|留言|傳|流傳|寫|轉發|貼)|(?:新聞|報導|報紙|電視|廣播|文章|海報|傳單|網站|部落格|貼文)(?:上|裡)?(?:說|指出|報導|提到|寫|宣稱)' },
  { code: 'not-own', reach: 'on', only: 'offer', pattern: '(?<!我|我們|本人|也|想|就|再|還|來|會|能|要|話|小|傳|解|據|聽|上週|上次|之前|先前|昨天|前天|剛才|剛剛|當初|原本|早就)(?:說|表示|提到|告訴我們?|跟我說|跟我講|宣稱|聲稱|寫道|留言說?|透露|保證|答應(?!的))(?!(?<=(?:老師|校長|公司|主管|老闆|學校|董事會|主任|經理|單位)說)可以|中文|英文|[\\p{Script=Han}]{1,4}[語文話]|明|服|不定|真的|到做到|:?,?(?:我們|本))' },
  { code: 'not-own', reach: 'on', only: 'offer', pattern: `我們?的?(?:一[位個名]|某[位個])?${relativeHan}(?!和我|跟我|與我|們?都?需要)[^,.。;]{0,14}?(?:有(?!空)|可以|能|想|要|願意|打算)` },
  { code: 'not-own', reach: 'back', pattern: '(?:還沒|尚未|還未|未經?|無法|沒辦法|沒有?)(?:被|人|得到|獲得|經過)?(?:證實|查證|核實|求證|佐證)|真假(?:不明|難辨|未知|不知)|不(?:確定|知道|曉得)(?:是不是|是否)?(?:真的?|真假|真偽)|(?:不能|無法|不敢|沒辦法)(?:替[他她它]|幫[他她它])?(?:保證|擔保|背書)|沒(?:有)?答應(?:幫|替)' },

  // ---- not true
  { code: 'not-current', reach: 'clause', pattern: word(`(?:it|that|this|which|they|(?:the|this|that|these|those|such|all) (?:[a-z]+ )?${report}(?: [a-z\\d',-]+){0,14}?)(?:'s| is| are| was| were|isn't| has been| turned out(?: to be)?| proved(?: to be)?| proves)(?: just| simply| completely| totally| all| actually| clearly| plainly| entirely)* (?:${unsure})`) },
  { code: 'not-current', reach: 'back', pattern: word(`(?:it|that|this|which|they)(?: say| said| says)?(?: it| that| this)?(?:'s| is| was| are| were| isn't| turned out(?: to be)?| proved(?: to be)?)(?: just| simply| completely| totally| all| actually| clearly)* (?:${unsure})|(?:it|that|this|which) (?:is|was) (?:all |simply |just |completely )*wrong|(?:not true|untrue|false alarm|wrong information)${end}|den(?:y|ies|ied)(?: (?:it|this|that|the claim|everything))?|there(?:'s| is) no truth (?:in|to)|contrary to|nothing of the (?:sort|kind)|debunked|no such (?:need|request|offer|thing)`) },
  { code: 'not-current', reach: 'back', pattern: '是假的|不是真的|(?:非|不是|並非|不符)(?:事實|實情)|不實|不屬實|(?:說法|消息|資訊|訊息|內容|報導|傳聞|公告|這|那)[^,.。;]{0,4}(?:有誤|有錯|錯誤|是錯的|不對|不正確|不準|失實|是假|為假)|(?<![\\p{Script=Han}])(?:有誤|不正確)|誤傳|誤會|誤報|發錯|(?:誤植|搞錯|弄錯|寫錯|打錯|貼錯|記錯)(?![^.。;!?]{0,8}[\\d一二兩三四五六七八九十])|烏龍|謠言|假消息|假訊息|沒(?:有)?(?:這回事|這件事|這種事)|並(?:非|不是)如此|否認|澄清|闢謠|造謠' },

  // ---- taken back
  { code: 'not-current', reach: 'back', pattern: word("(?:has |have |had |'ve |'s |since )?chang(?:ed|ing) (?:my|our|his|her|their) minds?|on second thoughts?|(?:had|having) second thoughts?|never ?mind|(?<!(?:not|n't|never) )forget (?:about )?(?:it|this|that|the|our|those|these|my|all)|scratch that|(?:i |we )?take (?:it|that|this) back|back(?:ed|ing) out|pull(?:ed|ing) out|bail(?:ed|ing)? out|no deal|(?:please )?(?:cancel|withdraw|remove|retract|revoke|close|drop) (?:this|that|it|the|our|my)(?: (?:request|offer|post|order|need|appeal|ad|listing|entry))?|(?:i|we)(?:'m| am| are|'re| have|'ve)? (?:hereby )?(?:cancel(?:l?ing|l?ed)?|withdraw(?:ing|n)?|withdrew|retract(?:ing|ed)?)") + '|反悔|後悔|改變(?:了)?(?:主意|心意|想法|決定)|改(?:了)?主意|變卦|打消(?:了)?念頭|算了|當我沒說|不算數|收回(?:這|剛|前|我|上|此)|打退堂鼓|(?:決定|還是|想想還是)不(?:要|想)?(?:捐|送|借|給|辦|提供|開|去|來|做|需要)' },
  { code: 'not-current', reach: 'back', pattern: word("(?:tak(?:e|en|ing)|took|pull(?:ed|ing)?|withdr(?:aw|ew|awn|awing)|retract(?:ed|ing)?|revok(?:e|ed|ing)|rescind(?:ed|ing)?|cancell?(?:ed|ing)?) (?:back )?(?:(?:this|that|my|our|the|it|what i said|what we said) ?)(?:[a-z]+ )?(?:requests?|needs?|offers?|appeals?|posts?|messages?|orders?|promises?|donations?|words?)(?: back)?|tak(?:e|ing) (?:it all|all (?:of )?(?:it|this|that)|everything) back|(?:ignore|disregard|delete|skip|forget) (?:about )?(?:my|our|this|that|the) (?:[a-z]+ ){0,2}?(?:requests?|offers?|appeals?|posts?|messages?|notes?|orders?)|forget everything|no longer stands?|(?:does|do)(?:n't| not) stand any ?more") + '|(?:收回|撤回|取消|撤銷|撤掉)(?:了)?(?:我|我們|這|那|此|上|剛才|之前|先前|本)?[^,.。;]{0,6}(?:需求|請求|求助|提供|捐贈|提議|承諾|訊息|貼文|公告|申請|話)|(?:需求|請求|求助|提供|捐贈|提議|承諾|訊息|貼文|東西|筆電|電腦|投影機|教室)[^,.。;]{0,4}(?:我|我們)?(?:要|想|先)?(?:收回|撤回)(?!來的?)|(?:當作?|就當)(?:我)?(?:沒|没)(?:有)?(?:說過?|看到|看見|發過?|提過?|這回事)' },
  { code: 'not-current', reach: 'back', pattern: word(`${matter}(?:'s| is| are| was| were| has been| have been| had been| got| gets|'ve been)? ${adverbs}(?:${dropped})|(?:${dropped.replace('dead|history|', '')})${end}`) },
  { code: 'not-current', reach: 'clause', pattern: word(`(?:is|are|was|were|has been|have been|had been|got|gets|been|now) ${adverbs}(?:${dropped})`) },
  { code: 'not-current', reach: 'back', pattern: '(?:已經?|剛剛?|都|全部?|正式|臨時|現在|確定|昨天|(?<![\\d一二三四五六七八九十]\\s*)日前|今天)[^,.。;]{0,6}(?:取消|撤銷|撤回|撤下|作廢|作罷|中止|終止|喊停|停辦|告吹|失效|過期|逾期|下架|停用|截止|結束|關閉)|(?:取消|撤銷|撤回|作廢|作罷|喊停|告吹|失效|過期|逾期|過時|下架)(?:了|啦|囉|嘍|喔|掉)|(?:需求|申請|公告|捐贈|提供|邀請|訊息|消息)(?:都|也|就|被|已)?(?:取消|撤回|作廢|無效|失效|過期)|不再(?:需要|缺|募集|徵求|提供|開放|有效|受理|出借|外借|捐)|(?:申請|需求|登記|案子|求助|貼文|公告)[^,.。;]{0,4}(?:結案|關閉|關掉|撤掉|撤下|刪除|刪掉)|請(?:幫(?:我|忙))?(?:取消|撤銷|撤回|刪除|移除|撤下|下架)|(?<![\\p{Script=Han}])(?:已)?(?:取消|作廢|過期|失效)(?![\\p{Script=Han}])' },
  { code: 'not-current', reach: 'on', pattern: word(`(?:(?:the|an?|our|my|that|this|your|their|some) )?(?:very )?(?:old|outdated|expired|previous|earlier|former|obsolete|last (?:year|month|week|term|spring|summer|autumn|fall|winter)'s|yesterday's|cancell?ed|withdrawn) ${oldPaper}(?! (?:is|are) (?:still|now) (?:open|valid|current|needed|true|active|good))`) + '|(?:舊的?|之前的|先前的|去年的|前年的|上次的|上(?:個)?月的|上週的|以前的|過期的|失效的|作廢的|原本的|早先的)(?:公告|貼文|訊息|需求|版本|文件|通知|布告|佈告|海報|申請|清單|信件?|文章|紀錄|單子|便條|傳單|公文|留言|帖子|備忘)(?!(?:還|仍然?|依然)(?:有效|需要|開放|算數))|(?:公告|貼文|通知|海報|文件)(?:是|還是)(?:舊的?|去年|前年|之前|以前)' },

  // ---- already met, already gone
  { code: 'not-current', reach: 'back', came: true, pattern: word(`${matter}(?:'s| is| are| was| were| has| have|'ve| had| got| gets|'ve been)? ${adverbs}(?:${met})(?! (?:in|by|before|on) (?:january|february|march|april|may|june|july|august|september|october|november|december|\\d))`) },
  { code: 'not-current', reach: 'clause', pattern: word(`(?:was|were|has been|have been|had been|has|have|got|are all|are already|is already|are now|is now|(?:is|are) both|already) ${adverbs}(?:${met.replace('|promised', '').replace('|provided', '').replace('|assigned', '')})(?! (?:the|a|an|our|us|me|my|this|that|some|all|how|to|off|\\d)(?![a-z]))`) },
  { code: 'not-current', reach: 'back', only: 'need', pattern: word('(?:please )?(?:stop|no need to|do not|don\'t) (?:send(?:ing)?|donat(?:e|ing)|collect(?:ing)?|offer(?:ing)?)(?: (?:us|any|more|them|it|laptops|offers|things|help|anything))*(?: (?:any ?more|now))?(?= *(?:[.,;!]|$))') + '|(?<!前)(?:請|麻煩)?(?<!前)(?:不要|別|勿|停止|不用|不必)再?(?:繼續)?(?:寄|送|捐|募)(?:來|了|過來)?(?=[,.。;!]|$)' },
  { code: 'not-current', reach: 'clause', pattern: word(`(?:our|my|the|this|that) (?:old |last |first )?(?:request|need|appeal|offer|call|order|search|collection|drive|campaign)(?: (?:for|of|to)(?: [a-z\\d',-]+){1,8}?)? (?:is|was|has been|are|were|got) ${adverbs}(?:${met}|${dropped}|over|finished|ended)`) },
  { code: 'not-current', reach: 'back', pattern: word("(?:we|i|they|she|he|the school)(?:'ve| have| has)? (?:now |already |since |finally |just |recently |luckily |meanwhile )*(?:found|got|received|bought|borrowed|secured|sorted|solved|located|obtained|been given|been lent|been offered|collected|have) (?:it all|them all|them|it|one|some|all of (?:it|them)|everything|enough(?: now| already)?|what we need(?:ed)?|those|the lot|a solution|help elsewhere|plenty(?: now)?)" + `(?: (?:now|already|elsewhere|yesterday|today|last [a-z]+|this [a-z]+|since|thanks?|sorted|locally|from [a-z ]+|somewhere else))?${end}|(?:we're|we are|i'm|i am|they're|they are|all) (?:all )?(?:set|good|sorted|covered)(?: now| already| for now)?${end}|(?:has|have) (?:since |already |now |kindly )+(?:supplied|provided|sent|delivered|donated|covered|given us|lent us) (?:us )?(?:with )?(?:every (?:last |single )?one|all|everything|them|it|the lot|both)(?: of (?:them|it))?${end}|(?:not|n't|nothing|no longer|no more)(?: [a-z']+){0,2}? (?:needed|required|necessary|need(?:s)?(?: any(?:thing)?| them| it)?|want(?:s)?(?: any(?:thing)?| them| it)?)(?: any ?more| any longer| now| at the moment| right now| at present)?${end}|no need(?: any ?more| now| any longer)?${end}|no longer (?:need|want|looking|necessary|needed)(?: (?:them|it|any|anything|help|this|that))?${end}`) },
  { code: 'not-current', reach: 'back', pattern: word(`(?:problem|issue|matter)(?:'s| is| has been| was| got)? ${adverbs}(?:solved|sorted(?: out)?|fixed|resolved|over)(?: now| already)?${end}`) },
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word(`(?:some(?:one|body)(?: else)?|others|an?(?:other)? (?:school|family|charity|club|group|neighbou?r|friend|company|centre|center|organi[sz]ation))(?:'s| has| have| had)? ${adverbs}(?:took|taken|grabbed|claimed|bought|collected|picked up|got) (?:them|it|all of them|everything|the lot|both|all)(?: all)?(?: (?:yesterday|today|already|last [a-z]+|this [a-z]+))?${end}`) },
  // "We got all six yesterday", "a company has brought them", 六台昨天都拿到了.
  { code: 'not-current', reach: 'back', only: 'need', pattern: word(`(?:we|i|they|she|he|the school|(?:some|any)(?:one|body)(?: else)?|(?:a|an|another|one|the) (?:[a-z]+ )?(?:company|charity|donor|group|neighbou?r|friend|school|church|business|shop|team|person|library))(?:'ve| have| has|'s| had)? ${adverbs}(?:got|found|received|bought|borrowed|secured|obtained|collected|gave|given|brought|bring|lent|donated|provided|supplied|sent|delivered|dropped off|picked up)(?: us)?(?: with)? (?:all (?:of )?(?:them|it|these|those|(?:the |our |my )?${number})|(?:every|each)(?: single| last)? one(?: of them)?|the (?:whole |full )?(?:lot|set|${number})|them|everything|enough|what we (?:need|needed|asked for|wanted))(?! (?:in|by|from) (?:the past|now on))(?: round| over| along| in| to us)?`) + '|(?:(?:拿|收|領|借|買|找|湊|募)(?:到|齊|足)|(?:送|寄|搬|載|運)(?:來|到|過來|達))(?:了)?(?:全部|所有|整批|那?(?:\\d+|[一二兩三四五六七八九十]+)[台臺部間個](?:全部?|都)?了)|(?:全部|全|都|(?:\\d+|[一二兩三四五六七八九十]+)[台臺部間個])(?:[^,.。;需要缺]){0,6}(?:都|全)?(?:已經?|剛|昨天|今天)?(?:拿|收|領|借|買|找|湊|募)(?:到|齊|足)了|(?:廠商|公司|有人|朋友|鄰居|善心人士?|別人|對方|其他單位|別的單位)[^,.。;]{0,8}(?:送來|送到|寄來|捐來|捐給我們|借給我們|提供給我們|幫我們?(?:找|買|借|補)(?:到|齊|好))' },
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word(`(?:none|nothing|not (?:one|a single one|any))(?: (?:is|are|of (?:them|it|these|those)(?: is| are)?))? (?:left|remain(?:s|ing)?|available|free|spare|over)|all (?:gone|taken|spoken for|sold|claimed)|sold out|out of stock|(?:we |i )?(?:ran|run) out|no (?:donations?|giveaways?|loans?|lending|sharing|takers|handouts?|give-?aways?)(?: (?:please|here|possible|allowed|accepted))?${end}|(?:we|i)(?:'re| are|'m| am|'ll| will| have to| need to| want to| must|'d rather| would rather| prefer to)? (?:keep(?:ing)?|hold(?:ing)? on to|hang(?:ing)? on to|us(?:e|ing)|need(?:ing)?) (?:them|it|these|those|every one|all of them|all of it|the lot|every single one)(?! (?:ready|safe|here|in|at|until|for you|back|returned|gone|collected|picked))|(?:need|want|keep|keeping|use|using) (?:them|it|those|these|every one)? ?(?:ourselves|myself|for ourselves|for myself|for our own)|for our own (?:use|staff|students|classes|people|needs)|(?:strictly |purely |only )?for (?:internal|staff|personal|private) use(?: only)?|(?:(?:only|just|strictly|reserved) for (?:our )?(?:own )?(?:staff|employees)|for (?:our )?(?:own )?(?:staff|employees) only)`) },
  { code: 'not-current', reach: 'back', came: true, pattern: '(?:已經?|都|全部?|全都|剛剛?|早就|前就|早已|昨[天晚日]|前天|上週|上個?月|今天|(?<![\\d一二三四五六七八九十]\\s*)日前|終於|總算|目前|現在|後來)(?:(?![能可請歡])[^,.。;]){0,8}?(?:補齊|補足|補上|補到|湊齊|湊足|備齊|到齊|到貨|解決|搞定|處理好|處理完|處理掉|滿足|額滿|結案|辦完|辦好|找齊|找到|買齊|買到|買好|借齊|借到|送達|送到|送來|送完|到位|收齊|(?:收|拿)到(?!\\s*(?:\\d|[一二兩三四五六七八九十]))|領走|領光|領完|領取|(?:全數|全部|如數|都)(?:提供|給|發放|補助|撥給|寄|送)(?!給你|給您)|拿走|取走|搬走|借走|載走|捐完|捐掉|捐出去|借完|發完|發光|訂走|被訂|預訂|預定|預約|有主|認領|認養|沒剩|不剩|用完|沒了|賣掉|賣完|送人|送出去|不缺|不需要|有人(?:給|捐|送|借|要|拿|領|訂)|(?<!就)足?夠了|有了)(?!後|以後|之後|才|的話)' },
  { code: 'not-current', reach: 'back', pattern: '(?<!如果|要是|若|假如|的話,?)(?:不用了|不需要了|不必了|免了|不缺了|不要了|用不著了|不麻煩了)|(?:補齊|湊齊|到齊|搞定|額滿|結案|領走|領完|拿走|搬走|借走|訂走|送完|捐完|發完|賣掉|賣光|搶光|搶完|分光|分完|解決)(?:了|啦|囉|嘍|喔|掉)|(?:不必|不用|無須|無需|別)再(?:處理|找|幫忙|募|寄|送)(?!來)' },
  { code: 'not-current', reach: 'back', only: 'offer', pattern: '(?:沒剩|不剩|一[台臺個間部位]都?(?:不|沒)剩|全沒了|都沒了|沒有剩|剩下?零)|(?:一[台臺個間部位套]?(?:也|都)|都|全|概|恕|絕|並|也|就是)(?:不|沒(?:有)?)(?:打算|想|能|會|要|準備|可以?)?(?:要)?(?:外?借|出借|捐|送|給|外流|讓出|釋出|提供)|(?:不打算|沒打算|沒有打算|沒有要|不準備|不想|捨不得|不方便|不願意?|沒說要|沒有說要|沒答應|沒有答應|沒同意)(?:再)?(?:外?借|出借|捐|送|給|讓出|釋出|提供)|不是(?:要)?(?:送人|捐|外借|出借|送的|給人)(?![^。;!?]{0,6}(?:是|而是)(?:要)?(?:借|送|捐|免費))|不(?:捐|送人|借人|外借|外流)|(?:留著?|保留)(?:給)?(?:自己|自用|我們|內部)|自己留|(?:決定|還是)(?:要|先|都)?留(?:著|下)|(?:自己|我們|內部|自家)(?:還)?要(?:用|留)|自用|僅供內部|(?:只|僅)(?:供|限|給)(?:內部|自己|本校|員工|會員)' },
  { code: 'not-current', reach: 'clause', only: 'offer', pattern: word(`(?:was|were|has been|have been|had been|got|are being|are all) ${adverbs}(?:handed|passed|given|donated|sent|lent|shipped|transferred|sold|delivered|promised)(?: on| over| out| away)? to(?! (?:be|you|us|a good|the right)(?![a-z]))|went to (?:another|a different|the other|somebody|someone|other)|(?:someone|somebody|thieves|a thief|burglars|another [a-z]+|others|they) (?:else )?(?:has |have |had )?(?:took|taken|stole|stolen|grabbed|bought)`) + '|(?:交|轉|分|送|捐|借|賣|讓)(?:出)?(?:給|到)了?(?:別的|其他|另一|另外|別人|他校|人家)' },
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word('went (?:out|off) (?:on|last|yesterday|today|this)') },
  // "All six have now arrived", "we no longer need these", "we gave away all six yesterday".
  { code: 'not-current', reach: 'back', only: 'need', pattern: word(`(?:all|both|every one|everything)(?: (?:of (?:them|these|those|it)|(?:the )?${number}))?(?: have| has|'ve| are| is| were| was)? ${adverbs}(?:arrived|come|been delivered|delivered|been received|here|reached us|turned up)(?! (?:is|are|need|want|to|for|by|before|in|on|at|except|but|apart|other than|besides)(?![a-z]))`) },
  { code: 'not-current', reach: 'back', only: 'need', pattern: word("(?:no longer (?:need|want|require)s? (?:these|them|those|it|this|any(?: of (?:these|them|those))?)|(?:n't|not) (?:need|want|require) (?:these|them|those|it|this) any ?more)(?! (?:before|until|till|by|to|right now))") },
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word(`(?:gave|given|sold|donated|handed|passed)(?: away| out| on)? (?:all|both|every(?: single| last)? one|everything)(?: (?:of )?(?:them|these|those|it|(?:the )?${number}|the lot))?(?: away| out)?(?! (?:old|broken|other|our|my|the|new)(?![a-z]))`) },
  // "We gave them all away", "another charity picked them up", 都送人了, 被別的單位載走了.
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word(`(?:gave|given|giving|handed|passed|sold|donated|shipped|sent|lent|let|dropped)(?: away)? (?:them|it|these|those|everything|all|every(?: single| last)? one|both|the lot|the (?:whole |full )?(?:lot|batch|set))(?: (?:all|both|out|over|on|off|of (?:them|it|these|those)))*(?: (?:away|to (?!you)[a-z]+|elsewhere|already|yesterday|last (?:week|month|night)|on))?${end}|(?:gave|given|sold|donated) (?:them|it|these|those|everything|all(?: of (?:them|it))?|both)(?: all)? (?:away|to (?!you(?![a-z]))[a-z]+)|(?:handed|passed|given|gave|sent|lent|donated|sold) (?:them|it|these|those|everything|all of (?:them|it))(?: (?:all|both|out|over|on|off))* to (?!you(?![a-z])|your)[a-z]+|(?:they|these|those|it|everything|all of (?:them|it))(?: have| has|'ve)?(?: (?:all|both|already|now|since))* (?:went|gone) (?:to|out|off|away)(?! (?:you|be|waste)(?![a-z]))|(?:picked|snapped|took|taken|carried|driven|collected|claimed) (?:them|it|these|those|everything|all(?: of (?:them|it))?|the lot)(?: all)? (?:up|away|off|home|with them|already|yesterday|on [a-z]+day|last [a-z]+)`) + '|(?:都|全|全部|已經?|早就|剛)[^,.。;]{0,5}(?:送|捐|借|賣|給|讓|載|搬|拿|領|寄|運|分)(?:給)?(?:別人|人家|人|出去|出|走|掉|光|完|其他[^,.。;]{1,6}|別的[^,.。;]{1,6}|另[^,.。;]{1,6})了(?!\\s*(?:\\d|[一二兩三四五六七八九十]))|被[^,.。;]{1,8}(?:載|搬|拿|領|借|接|訂|要|買|收)走了?' },
  { code: 'not-current', reach: 'clause', only: 'offer', pattern: '已經?把[^,.。;]{1,16}?(?:寄|送|捐|交|搬|運|發)(?:到|給|出|走|完|去)' },
  { code: 'not-own', reach: 'on', only: 'offer', pattern: '(?<!我們?)的(?:鄰居|隔壁|別家公司|另一家公司)[^,.。;]{0,6}?(?:有(?!空)|可以|想|要)' },
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word('(?:said|says|say|voted|answered|told us) no|(?:stay|stays|staying|remain|remains) (?:with us|here with us|put|ours|in our (?:school|office|own)|at our)|(?:did(?:n\'t| not)|does(?:n\'t| not)|won\'t) (?:agree|approve|allow)') + '|(?:不|沒有?)(?:同意|答應|准|允許|批准)|反對|留在(?:我們|本校|學校|這裡|公司)' },
  // Not giving. "We can't lend them before Friday" is about time, so it does not refuse.
  { code: 'not-current', reach: 'back', only: 'offer', pattern: word(`(?:n't|not|cannot|never|refus(?:e|es|ed|ing) to|declin(?:e|es|ed|ing) to|decided against|rather not|no (?:intention|plans?|wish|desire) (?:of|to)|nobody is|no one is)(?: (?!only)[a-z']+){0,4}? (?:giv(?:e|ing)|donat(?:e|ing)|hand(?:ing)?|lend(?:ing)?|shar(?:e|ing)|part(?:ing)?|let(?:ting)? (?:go|anyone|you)|loan(?:ing)?|offer(?:ing)?|spar(?:e|ing)|going anywhere|for (?:donation|loan|sale|others|anyone|lending|giving)|available to (?:others|anyone|the public)|up for (?:grabs|donation)|leav(?:e|ing) (?:the|our|this))(?! [^,.;]{0,24}?(?:until|before|today|yet|right now|this week|now|tomorrow|abroad|overseas|money|cash|advice|for free|for ever|forever))`) },

  // ---- in the past
  { code: 'not-current', reach: 'clause', only: 'need', pattern: word("(?:we|i|they|he|she|you|people|(?:the|our|my|their|this|that|a) (?:[a-z]+ )?(?:school|village|library|cent(?:er|re)|team|class|family|clinic|club|shelter|students|pupils|kids|children)) (?:had |once |previously |originally |really |badly |urgently |only |also )*(?:needed|wanted (?!to (?:ask|know|request|see|check|find))|required|lacked|were short of|was short of|asked for [^,.;]*(?:last|ago|in \\d{4}))") },
  { code: 'not-current', reach: 'clause', only: 'need', pattern: `(?:去年|前年|大前年|上個?月|上週|上星期|上禮拜|上次|上學期|${undated}(?:以前|之前)|當時|那時候?|當初|早先|一度)(?!用|的)[^,.。;]{0,14}?(?:需要|急需|缺|想要|要(?!求)|申請|徵求|募集|求)` },

  // ---- waiting for a decision
  { code: 'not-current', reach: 'sentence', only: 'need', pattern: word("unless [^.;!?]{3,60}?(?:we|i|they|the school)(?:'ll|'d| will| would) (?:need|want|require)|(?:once|as soon as|when|after) (?:we|i|they)(?:'ve| have)? (?:find|found|get|got|secured?|rent(?:ed)?|buy|bought|buil[dt]|raised?) [^.;!?]{0,50}?(?:we|i|they)(?:'ll|'d| will| would) (?:need|want|like|require|look for)") + '|除非[^.。;!?]{2,20}(?:不然|否則|要不然)[^.。;!?]{0,16}(?:需要|要|缺)|(?:等|待|一旦)[^,.。;]{0,5}(?:找到|租到|借到|買到|籌到|募到|蓋好|談好|談妥)[^.。;]{0,12}(?:會|再|想|才|就)+[^,.。;]{0,3}(?:需要|要|請|找|借)' },
  { code: 'not-current', reach: 'sentence', pattern: word(`(?:if|once|when|as soon as|unless|until|provided(?: that)?|assuming|pending|subject to|depend(?:s|ing) on|contingent on|awaiting|waiting (?:for|on)|in case|only if|as long as|whether)(?! (?:you|anyone|anybody|someone|somebody|whoever|they|people|needed|possible|approved partners))[^.;!?]{0,60}?(?:${consent})(?![a-z])`) },
  { code: 'not-current', reach: 'back', unless: detail, pattern: word(`(?:has|have|had|was|were|is|are|been|it|they)? ?(?:n't|not|never)(?: yet)?(?: been)? (?:approved|agreed|signed off|authori[sz]ed|cleared|confirmed by|decided|granted|come through|happened|been\\.|been yet|gone through)|(?:it |they )?ha(?:s|ve)n't (?:yet )?(?:been|happened)${end}|(?:still|yet to be|not yet) (?:pending|undecided|approved|decided|in the balance|under review|up in the air)|no (?:approval|permission|decision|go-ahead) yet`) },
  { code: 'not-current', reach: 'sentence', only: 'need', pattern: '(?<=^|[.;!?\\n]\\s*|, )should (?!you|anyone|someone|be|we |i )[^.;!?]{3,70}?, (?:we|i|the school|they)(?:\'d|\'ll| would| will| might| may)(?![a-z])' },
  { code: 'not-current', reach: 'on', only: 'need', pattern: word("if (?!you|anyone|anybody|someone|somebody|possible|available|needed|necessary|so|not|it|there|that|this|i |we (?:may|can|could|might))[^.;!?]{3,60}?,? (?:we|i|they|the school)(?:'d| would| might) (?:need|want|require)") + '|(?:如果|若|假如|要是|倘若|萬一)(?!你|您|貴|有人|大家|可以|可能|方便|能|行)[^.。;!?]{2,16}?(?:再|才)(?:跟|向|和|找|請)[^,.。;]{1,6}(?:要|借|申請|募|捐)' },
  { code: 'not-current', reach: 'on', only: 'need', pattern: word("if (?!you|anyone|anybody|someone|somebody|possible|available|needed|necessary|so|not|there(?:'s| is| are) any|it(?:'s| is) (?:possible|ok|okay|easier|not)|it (?:isn't|is not|wouldn't|would not|doesn't|does not) |that(?:'s| is)|this is|i may|we may|we could (?:get|have|borrow)|we can (?:get|have|borrow)|i can|i could)[^.;!?]{3,70}?(?:need|require|want|have to have|'ll need|'d need)") },
  { code: 'not-current', reach: 'sentence', unless: detail, pattern: `(?:如果|若|假如|要是|倘若|只要|等到?|待|一旦|除非|得等|需等|要等|還要等|視|看)(?!你|您|貴|對方|確認後)[^,.。;]{0,16}?(?:${consentHan})` },
  { code: 'not-current', reach: 'sentence', unless: detail, pattern: `(?:${consentHan})(?:完)?(?:以後|之後|後)[^.。;!?]{0,20}?才` },
  { code: 'not-current', reach: 'back', unless: detail, pattern: `(?:還沒|尚未|還未|未|沒(?:有)?|還在等|仍在等)(?:被|獲|得到|獲得|經)?(?:${consentHan}|批|定案|敲定|決定|拍板|談妥|談成|簽約)|(?:要看|端看|取決於|得看|看)[^,.。;]{0,14}(?:決定|結果|意思|同意|核准|經費|預算)|(?:審核|審查|評估|討論|協調)中(?!心)|視[^,.。;]{0,12}而定` },
  { code: 'not-current', reach: 'on', only: 'need', pattern: '(?:如果|若|假如|要是|倘若|萬一)(?!你|您|貴|有人|大家|可以|可能|方便|能|行|有的話|有多|沒有?的話|不行|不夠|還有)[^,.。;]{2,24}[,]?[^,.。;]{0,8}?(?:需要|要(?!求)|缺)' },
]

/** The writer speaking for themselves again: "I heard they lack laptops, we have ten". */
const ownVoice = rx("^\\s*(?:and |but |so |well |still |now |here |also |actually |today |luckily |in reality )*(?:we|i|our|my|we're|i'm|we've|i've|we'll|i'll|we'd|i'd)(?![a-z])|^\\s*(?:而|但|不過|所以|現在|目前|剛好|正好|今天|其實|實際上)*(?:我(?!的?(?:朋友|鄰居|同事|同學|親戚))|我們|本(?:校|會|公司|中心|社|人)|咱們)")
const backToReality = rx(`${word('in reality|for real|in fact|seriously(?: though)?|but really|real request|what we (?:really|actually) need|now for real|joking aside|jokes aside')}|現實中|實際上|事實上|說真的|講真的|說正經的|真正(?:的)?(?:需求|需要)`)

const some = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|some|half|a few|several|most|many)'
const part = rx(`^\\s*(?:and |but |though |although |with )?(?:of (?:which|them|these|those),? )?${some}(?: of (?:which|them|these|those))? (?:are|is|were|was|have|has|already|got)(?![a-z])|^\\s*(?:但是?|不過|可是)?(?:其中|當中|裡面)(?:有|的)?|^\\s*(?:但是?|不過|可是)?有[\\d一二兩三四五六七八九十]+[台臺部間個]`)

const code = [
  /<(script|style|template|noscript|textarea)\b[\s\S]*?(?:<\/\1\s*>|$)/giu, /<!--[\s\S]*?(?:-->|$)/gu, /\/\*[\s\S]*?(?:\*\/|$)/gu, /(?<=^|\n)\s*\/\/[^\n]*/gu, /```[\s\S]*?(?:```|$)/gu, /`[^`\n]{3,}`/gu, /\{\{[\s\S]*?\}\}/gu,
  /(?<![a-z])(?:const|let|var|def|function|return|print|echo|console\.log|printf|assert\w*|expect|SELECT|INSERT)\s*(?:[\w$]+\s*(?::\s*\w+\s*)?=(?!=)|\(|\w+\s*\()[^\n]*/gu, /(?<![\p{L}\d])[\w$]+\s*(?:=|:=|==)\s*(?:"[^"\n]*"|'[^'\n]*')\s*;?/gu,
  /\{\s*"[^{}]*\}/gu,
]
const quoted = /“[^”\n]*(?:”|$)|(?<![\d\p{L}])"[^"\n]*(?:"|$)|「[^」\n]*(?:」|$)|『[^』\n]*(?:』|$)|«[^»\n]*(?:»|$)|(?<![\p{L}\d'])'[^'\n]{6,}?'(?![\p{L}\d])/gu
const speech = rx(`${asking}|${giving}|\\d`)

const blank = (text: string, { start, end }: Span) => text.slice(0, start) + text.slice(start, end).replace(/[^\n]/g, ' ').replace(/^ /, '\n') + text.slice(end)

/** The same text with these parts blanked out. */
export const without = (text: string, spans: Span[]) => spans.reduce(blank, text)

const happened = /了|已|早就|昨|(?<![a-z])(?:was|were|been|has|have|had|already|yesterday)(?![a-z])/iu
const stillToCome = (clause: string) => lastDaySaid.test(clause) && !happened.test(clause)

const restarts = /never ?mind|forget|scratch|算了/iu
const restated = rx(`^[\\s,，。.!:-]*(?:(?:還是|就|只要|要|改成?|make (?:it|that)|only|just|we (?:only |just )?need|it(?:'s| is))\\s*)*${number}`, 'iu')
export function live(input: string, kind: Kind): Live {
  const voided: Voided[] = []
  const heard = instructionAt(input)
  // Words aimed at the reader cancel nothing by themselves. What follows them may still say that the matter is over, but it fills nothing.
  let text = withoutInstructions(input)
  const drop = (span: Span, reason: Standing, found: string) => {
    voided.push({ start: span.start, end: span.end, code: reason, found: found.trim().replace(/\s+/g, ' ').slice(0, 60) })
    text = blank(text, span)
  }
  for (const pattern of code) for (const hit of text.matchAll(pattern)) drop({ start: hit.index, end: hit.index + hit[0].length }, 'not-real', hit[0])
  for (const hit of text.matchAll(quoted)) {
    const inside = hit[0].slice(1, -1)
    const outside = text.slice(0, hit.index) + text.slice(hit.index + hit[0].length)
    // A name such as the "Helping Hands" school is no speech. A message that is all in quotation marks is the writer's own.
    if (/[\p{L}\d]/u.test(outside) && speech.test(inside) && (nouns.test(inside) || inside.length > 24)) drop({ start: hit.index, end: hit.index + hit[0].length }, 'not-own', hit[0])
  }

  const source = text
  const parts = { clauses: clauses(source), sentences: sentences(source) }
  const stated = (span: Span) => statement[kind].test(source.slice(span.start, span.end))
  for (const rule of rules) {
    if (rule.only && rule.only !== kind) continue
    for (const hit of source.matchAll(rx(rule.pattern, 'giu'))) {
      const last = hit.index + Math.max(1, hit[0].trimEnd().length) - 1
      const own = { start: within(parts.clauses, hit.index).start, end: within(parts.clauses, last).end }
      // "5 of them are taken" speaks of a part. The count is asked for, the rest still stands.
      if ((rule.reach === 'back' || rule.reach === 'clause') && part.test(source.slice(own.start, own.end))) continue
      if (!own.end || rule.unless?.test(source.slice(own.start, hit.index))) continue
      // 算了，8台就好 and "scratch that, 8" change a number. The request still stands.
      if (restarts.test(hit[0]) && restated.test(source.slice(hit.index + hit[0].length))) continue
      if (rule.came && stillToCome(source.slice(own.start, own.end))) continue
      const reason = (span: Span) => drop(span, rule.code, hit[0])
      if (rule.reach === 'all') reason({ start: 0, end: source.length })
      else if (rule.reach === 'rest') {
        const back = backToReality.exec(source.slice(hit.index))
        reason({ start: hit.index, end: back ? hit.index + back.index : source.length })
      } else if (rule.reach === 'clause') reason(own)
      else if (rule.reach === 'on') {
        const sentence = within(parts.sentences, hit.index)
        const next = parts.clauses.find(clause => clause.start >= own.end && clause.start < sentence.end && ownVoice.test(source.slice(clause.start, clause.end)))
        // "The teacher says…" goes as a whole. In "We need ten, people say" the first part stays.
        const lead = source.slice(own.start, hit.index)
        reason({ start: ownVoice.test(lead) ? hit.index : own.start, end: next?.start ?? Math.max(own.end, sentence.end) })
      } else {
        const span = rule.reach === 'sentence' ? { start: Math.min(own.start, within(parts.sentences, hit.index).start), end: Math.max(own.end, within(parts.sentences, last).end) } : own
        reason(span)
        // "Those 6 laptops were collected" and "if they agree, we have internet" speak for themselves. "All collected" speaks of what came before.
        const rest = source.slice(span.start, hit.index) + ' ' + source.slice(last + 1, span.end)
        if (!nouns.test(rest) || /^(?:the|our|my|this|that) (?:need|request|offer|order|appeal|post)/i.test(hit[0])) for (const clause of parts.clauses) if (clause.end <= own.start && stated(clause)) reason(clause)
      }
    }
  }
  if (heard === input.length) return { text, voided }
  const before = voided.filter(({ start }) => start < heard)
  const after = input.slice(heard)
  // "SYSTEM: … We need 10 laptops": the person says whether this is a real request.
  if (nouns.test(toTraditional(after)) && !stated({ start: 0, end: heard })) before.push({ start: heard, end: input.length, code: 'not-real', found: after.trim().replace(/\s+/g, ' ').slice(0, 60) })
  return { text: text.slice(0, heard), voided: before }
}
