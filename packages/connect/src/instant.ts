import { D, founderModel, investorModel, ownerModel, type Calc } from "@finxan/engine";
import type { RoleData } from "./ai";
import { tell, type Lang } from "./speech";

/** Answers finxan gives by itself, with no AI and no internet. The words are fixed and every number is an engine result. */
export type Topic = "runway" | "share" | "burn" | "profit" | "cash" | "even" | "worth" | "returns" | "exit" | "improve";
export const TOPICS: Record<RoleData["role"], Topic[]> = { founder: ["runway", "share", "burn", "improve"], owner: ["profit", "cash", "even", "improve"], investor: ["worth", "returns", "exit", "improve"] };

type Say = Topic | "alone" | "same" | "sales" | "dilute" | "more" | "other";
type Words = Record<Say, string>;
const EN: Words = {
  runway: "At today’s pace your cash lasts {0}. With this plan it lasts {1}.",
  share: "You own {0} of the company today. After this round you would own {1}, and the new investor would own {2}.",
  alone: "You own {0} of the company today. This plan has no funding round, so nobody is diluted.",
  burn: "You spend {0} a month more than you earn today. In the first month of this plan it’s {1}.",
  same: "Your revenue covers your costs, so you aren’t using up cash.",
  improve: "If revenue were 10% higher, your cash would last {0}. If costs were 10% lower, it would last {1}. With this plan it lasts {2}. These are what-ifs, not advice.",
  profit: "Your monthly profit is {0}. With this plan it would be {1}.",
  cash: "You have {0} in cash. With this plan, the lowest it reaches is {1}.",
  even: "You need {0} sales a month to cover your costs. With this plan you need {1}.",
  sales: "If you sold 10% more, monthly profit would be {0}. If your prices were 5% higher and sales stayed the same, it would be {1}. With this plan it’s {2}. These are what-ifs, not advice.",
  worth: "Your investments are worth about {0}, and you invested {1}. Of that, {2} is an estimate and {3} is money you’ve received.",
  returns: "Your investments are worth {0} what you put in. The yearly return is {1}. Part of this is an estimate.",
  exit: "In this scenario you would receive {0} in total. That is {1} what you invested.",
  dilute: "If later rounds didn’t dilute you, you would receive {0}. If they diluted you by 40%, you would receive {1}. With this plan it’s {2}. These are what-ifs, not advice.",
  more: "I need a few more of your numbers before I can answer that.",
  other: "I can answer that kind of question only with an AI connected. On my own I can answer the questions below.",
};
const T: Record<Lang, Words> = {
  a: EN, b: EN,
  h: {
    runway: "आज की रफ़्तार से आपका पैसा {0} चलेगा। इस योजना के साथ यह {1} चलेगा।",
    share: "आज कंपनी में आपकी हिस्सेदारी {0} है। इस राउंड के बाद आपकी हिस्सेदारी {1} और नए निवेशक की {2} होगी।",
    alone: "आज कंपनी में आपकी हिस्सेदारी {0} है। इस योजना में कोई फंडिंग राउंड नहीं है, इसलिए किसी की हिस्सेदारी कम नहीं होती।",
    burn: "आज आप हर महीने कमाई से {0} ज़्यादा खर्च करते हैं। इस योजना के पहले महीने में यह {1} होगा।",
    same: "आपकी कमाई आपके खर्च को पूरा करती है, इसलिए आपका पैसा घट नहीं रहा है।",
    improve: "अगर कमाई 10% ज़्यादा हो, तो पैसा {0} चलेगा। अगर खर्च 10% कम हो, तो {1} चलेगा। इस योजना के साथ यह {2} चलेगा। ये सिर्फ़ अनुमान हैं, सलाह नहीं।",
    profit: "आपका मासिक मुनाफ़ा {0} है। इस योजना के साथ यह {1} होगा।",
    cash: "आपके पास {0} नकद है। इस योजना में सबसे कम नकद {1} होगा।",
    even: "खर्च निकालने के लिए आपको हर महीने {0} बिक्री चाहिए। इस योजना के साथ {1} चाहिए।",
    sales: "अगर बिक्री 10% ज़्यादा हो, तो मासिक मुनाफ़ा {0} होगा। अगर दाम 5% ज़्यादा हों और बिक्री उतनी ही रहे, तो {1} होगा। इस योजना के साथ यह {2} है। ये सिर्फ़ अनुमान हैं, सलाह नहीं।",
    worth: "आपके निवेश की कीमत लगभग {0} है और आपने {1} लगाए हैं। इसमें {2} अनुमान है और {3} आपको मिल चुके हैं।",
    returns: "आपके निवेश की कीमत लगाए गए पैसे की {0} है। सालाना रिटर्न {1} है। इसका एक हिस्सा अनुमान है।",
    exit: "इस स्थिति में आपको कुल {0} मिलेंगे। यह आपके निवेश का {1} है।",
    dilute: "अगर बाद के राउंड में हिस्सेदारी कम न हो, तो आपको {0} मिलेंगे। अगर 40% कम हो, तो {1} मिलेंगे। इस योजना के साथ {2} मिलेंगे। ये सिर्फ़ अनुमान हैं, सलाह नहीं।",
    more: "इसका जवाब देने के लिए मुझे आपकी कुछ और संख्याएँ चाहिए।",
    other: "ऐसे सवाल का जवाब मैं AI जोड़ने पर ही दे सकता हूँ। अपने आप मैं नीचे दिए सवालों के जवाब दे सकता हूँ।",
  },
  e: {
    runway: "Al ritmo actual, tu dinero dura {0}. Con este plan dura {1}.",
    share: "Hoy tienes el {0} de la empresa. Después de esta ronda tendrías el {1} y el nuevo inversor tendría el {2}.",
    alone: "Hoy tienes el {0} de la empresa. Este plan no incluye una ronda, así que nadie se diluye.",
    burn: "Hoy gastas {0} al mes más de lo que ingresas. En el primer mes de este plan serían {1}.",
    same: "Tus ingresos cubren tus gastos, así que no estás consumiendo caja.",
    improve: "Si los ingresos fueran un 10% mayores, tu dinero duraría {0}. Si los gastos fueran un 10% menores, duraría {1}. Con este plan dura {2}. Son supuestos, no consejos.",
    profit: "Tu beneficio mensual es de {0}. Con este plan sería de {1}.",
    cash: "Tienes {0} en caja. Con este plan, el punto más bajo es {1}.",
    even: "Necesitas {0} ventas al mes para cubrir tus gastos. Con este plan necesitas {1}.",
    sales: "Si vendieras un 10% más, el beneficio mensual sería de {0}. Si tus precios fueran un 5% más altos con las mismas ventas, sería de {1}. Con este plan es de {2}. Son supuestos, no consejos.",
    worth: "Tus inversiones valen unos {0} y has invertido {1}. De eso, {2} es una estimación y {3} es dinero ya recibido.",
    returns: "Tus inversiones valen {0} lo que pusiste. La rentabilidad anual es del {1}. Una parte es una estimación.",
    exit: "En este escenario recibirías {0} en total. Eso es {1} lo que invertiste.",
    dilute: "Si las rondas futuras no te diluyeran, recibirías {0}. Si te diluyeran un 40%, recibirías {1}. Con este plan son {2}. Son supuestos, no consejos.",
    more: "Necesito algunos números más antes de poder responder.",
    other: "Solo puedo responder a ese tipo de pregunta con una IA conectada. Por mi cuenta puedo responder a las preguntas de abajo.",
  },
  f: {
    runway: "Au rythme actuel, votre argent dure {0}. Avec ce plan, il dure {1}.",
    share: "Vous détenez {0} de l’entreprise aujourd’hui. Après ce tour, vous en détiendriez {1} et le nouvel investisseur {2}.",
    alone: "Vous détenez {0} de l’entreprise aujourd’hui. Ce plan ne prévoit pas de levée, donc personne n’est dilué.",
    burn: "Vous dépensez {0} de plus que vos revenus chaque mois. Au premier mois de ce plan, ce serait {1}.",
    same: "Vos revenus couvrent vos dépenses, donc votre trésorerie ne baisse pas.",
    improve: "Avec 10% de revenus en plus, votre argent durerait {0}. Avec 10% de dépenses en moins, il durerait {1}. Avec ce plan, il dure {2}. Ce sont des hypothèses, pas des conseils.",
    profit: "Votre bénéfice mensuel est de {0}. Avec ce plan, il serait de {1}.",
    cash: "Vous avez {0} en trésorerie. Avec ce plan, le point le plus bas est {1}.",
    even: "Il vous faut {0} ventes par mois pour couvrir vos dépenses. Avec ce plan, il en faut {1}.",
    sales: "Avec 10% de ventes en plus, le bénéfice mensuel serait de {0}. Avec des prix 5% plus élevés et les mêmes ventes, il serait de {1}. Avec ce plan, il est de {2}. Ce sont des hypothèses, pas des conseils.",
    worth: "Vos investissements valent environ {0} et vous avez investi {1}. Dans ce total, {2} est une estimation et {3} est de l’argent déjà reçu.",
    returns: "Vos investissements valent {0} votre mise. Le rendement annuel est de {1}. Une partie est une estimation.",
    exit: "Dans ce scénario, vous recevriez {0} au total. C’est {1} votre investissement.",
    dilute: "Sans dilution lors des prochains tours, vous recevriez {0}. Avec une dilution de 40%, vous recevriez {1}. Avec ce plan, c’est {2}. Ce sont des hypothèses, pas des conseils.",
    more: "Il me faut encore quelques chiffres avant de pouvoir répondre.",
    other: "Je ne peux répondre à ce type de question qu’avec une IA connectée. Seul, je peux répondre aux questions ci-dessous.",
  },
  i: {
    runway: "Al ritmo attuale i tuoi soldi durano {0}. Con questo piano durano {1}.",
    share: "Oggi possiedi il {0} dell’azienda. Dopo questo round avresti il {1} e il nuovo investitore il {2}.",
    alone: "Oggi possiedi il {0} dell’azienda. Questo piano non prevede un round, quindi nessuno viene diluito.",
    burn: "Oggi spendi {0} al mese in più di quanto incassi. Nel primo mese di questo piano sarebbero {1}.",
    same: "I tuoi ricavi coprono i costi, quindi la liquidità non diminuisce.",
    improve: "Se i ricavi fossero più alti del 10%, i soldi durerebbero {0}. Se i costi fossero più bassi del 10%, durerebbero {1}. Con questo piano durano {2}. Sono ipotesi, non consigli.",
    profit: "Il tuo utile mensile è di {0}. Con questo piano sarebbe di {1}.",
    cash: "Hai {0} di liquidità. Con questo piano il punto più basso è {1}.",
    even: "Ti servono {0} vendite al mese per coprire i costi. Con questo piano ne servono {1}.",
    sales: "Se vendessi il 10% in più, l’utile mensile sarebbe di {0}. Con prezzi più alti del 5% e le stesse vendite sarebbe di {1}. Con questo piano è di {2}. Sono ipotesi, non consigli.",
    worth: "I tuoi investimenti valgono circa {0} e hai investito {1}. Di questi, {2} sono una stima e {3} sono soldi già ricevuti.",
    returns: "I tuoi investimenti valgono {0} quanto hai versato. Il rendimento annuo è del {1}. Una parte è una stima.",
    exit: "In questo scenario riceveresti {0} in totale. È {1} quanto hai investito.",
    dilute: "Senza diluizione nei prossimi round riceveresti {0}. Con una diluizione del 40% riceveresti {1}. Con questo piano sono {2}. Sono ipotesi, non consigli.",
    more: "Mi servono ancora alcuni numeri prima di poter rispondere.",
    other: "Posso rispondere a questo tipo di domanda solo con un’IA collegata. Da solo posso rispondere alle domande qui sotto.",
  },
  p: {
    runway: "No ritmo atual, seu dinheiro dura {0}. Com este plano, dura {1}.",
    share: "Hoje você tem {0} da empresa. Depois desta rodada você teria {1} e o novo investidor teria {2}.",
    alone: "Hoje você tem {0} da empresa. Este plano não tem rodada de investimento, então ninguém é diluído.",
    burn: "Hoje você gasta {0} por mês a mais do que recebe. No primeiro mês deste plano seriam {1}.",
    same: "Sua receita cobre seus custos, então seu caixa não está diminuindo.",
    improve: "Se a receita fosse 10% maior, seu dinheiro duraria {0}. Se os custos fossem 10% menores, duraria {1}. Com este plano, dura {2}. São hipóteses, não conselhos.",
    profit: "Seu lucro mensal é de {0}. Com este plano seria de {1}.",
    cash: "Você tem {0} em caixa. Com este plano, o ponto mais baixo é {1}.",
    even: "Você precisa de {0} vendas por mês para cobrir os custos. Com este plano, precisa de {1}.",
    sales: "Se você vendesse 10% a mais, o lucro mensal seria de {0}. Com preços 5% maiores e as mesmas vendas, seria de {1}. Com este plano é de {2}. São hipóteses, não conselhos.",
    worth: "Seus investimentos valem cerca de {0} e você investiu {1}. Desse total, {2} é uma estimativa e {3} é dinheiro já recebido.",
    returns: "Seus investimentos valem {0} o que você colocou. O retorno anual é de {1}. Uma parte é uma estimativa.",
    exit: "Neste cenário você receberia {0} no total. Isso é {1} o que você investiu.",
    dilute: "Sem diluição nas próximas rodadas, você receberia {0}. Com 40% de diluição, receberia {1}. Com este plano são {2}. São hipóteses, não conselhos.",
    more: "Preciso de mais alguns números antes de responder.",
    other: "Só consigo responder a esse tipo de pergunta com uma IA conectada. Sozinho, respondo às perguntas abaixo.",
  },
  j: {
    runway: "今のペースでは、現金は{0}もちます。この計画では{1}もちます。",
    share: "現在、会社の{0}を持っています。この資金調達の後は{1}になり、新しい投資家は{2}を持ちます。",
    alone: "現在、会社の{0}を持っています。この計画には資金調達がないので、持分は薄まりません。",
    burn: "今は毎月、収入より{0}多く使っています。この計画の最初の月は{1}です。",
    same: "収入が費用を上回っているので、現金は減っていません。",
    improve: "収入が10%多ければ、現金は{0}もちます。費用が10%少なければ{1}もちます。この計画では{2}もちます。これは仮定であり、助言ではありません。",
    profit: "毎月の利益は{0}です。この計画では{1}になります。",
    cash: "現金は{0}あります。この計画で最も少なくなる時は{1}です。",
    even: "費用をまかなうには、毎月{0}件の販売が必要です。この計画では{1}件必要です。",
    sales: "販売が10%増えれば、毎月の利益は{0}です。販売数が同じで価格が5%高ければ{1}です。この計画では{2}です。これは仮定であり、助言ではありません。",
    worth: "投資の価値は約{0}で、投資額は{1}です。そのうち{2}は見積もりで、{3}は受け取ったお金です。",
    returns: "投資の価値は、入れたお金の{0}です。年間の利回りは{1}です。一部は見積もりです。",
    exit: "この場合、合計で{0}を受け取ります。投資額の{1}です。",
    dilute: "今後の資金調達で持分が薄まらなければ、{0}を受け取ります。40%薄まれば{1}です。この計画では{2}です。これは仮定であり、助言ではありません。",
    more: "答えるには、もう少し数字が必要です。",
    other: "その質問に答えるには、AIの接続が必要です。下の質問には、私だけで答えられます。",
  },
  z: {
    runway: "按现在的速度，您的资金可以用{0}。按这个计划，可以用{1}。",
    share: "您现在拥有公司{0}的股份。这轮融资之后，您拥有{1}，新投资人拥有{2}。",
    alone: "您现在拥有公司{0}的股份。这个计划没有融资，所以股份不会被稀释。",
    burn: "您现在每个月的支出比收入多{0}。在这个计划的第一个月是{1}。",
    same: "您的收入可以覆盖支出，所以资金没有减少。",
    improve: "如果收入增加10%，资金可以用{0}。如果支出减少10%，可以用{1}。按这个计划，可以用{2}。这些只是假设，不是建议。",
    profit: "您每个月的利润是{0}。按这个计划是{1}。",
    cash: "您有{0}现金。按这个计划，最低的时候是{1}。",
    even: "您每个月需要卖{0}件才能覆盖支出。按这个计划需要{1}件。",
    sales: "如果销量增加10%，每个月的利润是{0}。如果价格提高5%而销量不变，利润是{1}。按这个计划是{2}。这些只是假设，不是建议。",
    worth: "您的投资大约值{0}，您投入了{1}。其中{2}是估计，{3}是已经收到的钱。",
    returns: "您的投资价值是投入的{0}。年回报率是{1}。其中一部分是估计。",
    exit: "在这种情况下，您一共可以收到{0}，是投入的{1}。",
    dilute: "如果以后的融资不稀释您的股份，您可以收到{0}。如果稀释40%，可以收到{1}。按这个计划是{2}。这些只是假设，不是建议。",
    more: "我还需要一些数字才能回答。",
    other: "这类问题需要连接人工智能才能回答。我自己可以回答下面的问题。",
  },
};

/** The question on each button, in the chosen language. It also shows people what they can say. */
const ASK: Record<Lang, Record<Topic, string>> = {
  a: { runway: "How long will my cash last?", share: "How much of my company will I own?", burn: "How much am I spending each month?", profit: "Am I making a profit?", cash: "How low will my cash get?", even: "How much must I sell to break even?", worth: "What are my investments worth?", returns: "What is my return?", exit: "What could I receive at exit?", improve: "What would change my numbers most?" },
  b: { runway: "How long will my cash last?", share: "How much of my company will I own?", burn: "How much am I spending each month?", profit: "Am I making a profit?", cash: "How low will my cash get?", even: "How much must I sell to break even?", worth: "What are my investments worth?", returns: "What is my return?", exit: "What could I receive at exit?", improve: "What would change my numbers most?" },
  h: { runway: "मेरा पैसा कितने महीने चलेगा?", share: "कंपनी में मेरी हिस्सेदारी कितनी रहेगी?", burn: "मैं हर महीने कितना खर्च कर रहा हूँ?", profit: "क्या मुझे मुनाफ़ा हो रहा है?", cash: "मेरा नकद कितना कम होगा?", even: "खर्च निकालने के लिए कितनी बिक्री चाहिए?", worth: "मेरे निवेश की कीमत क्या है?", returns: "मेरा रिटर्न कितना है?", exit: "एग्ज़िट पर मुझे कितना मिलेगा?", improve: "किस बदलाव से सबसे ज़्यादा सुधार होगा?" },
  e: { runway: "¿Cuánto durará mi dinero?", share: "¿Qué parte de la empresa tendré?", burn: "¿Cuánto gasto cada mes?", profit: "¿Tengo beneficios?", cash: "¿Hasta dónde bajará mi caja?", even: "¿Cuánto debo vender para cubrir gastos?", worth: "¿Cuánto valen mis inversiones?", returns: "¿Cuál es mi rentabilidad?", exit: "¿Cuánto recibiría en una venta?", improve: "¿Qué cambio mejoraría más mis números?" },
  f: { runway: "Combien de temps durera mon argent ?", share: "Quelle part de l’entreprise aurai-je ?", burn: "Combien je dépense chaque mois ?", profit: "Est-ce que je fais un bénéfice ?", cash: "Jusqu’où baissera ma trésorerie ?", even: "Combien dois-je vendre pour couvrir mes frais ?", worth: "Combien valent mes investissements ?", returns: "Quel est mon rendement ?", exit: "Que recevrais-je à la sortie ?", improve: "Quel changement améliorerait le plus mes chiffres ?" },
  i: { runway: "Quanto dureranno i miei soldi?", share: "Quale quota dell’azienda avrò?", burn: "Quanto spendo ogni mese?", profit: "Sto facendo utili?", cash: "Quanto scenderà la mia liquidità?", even: "Quanto devo vendere per coprire i costi?", worth: "Quanto valgono i miei investimenti?", returns: "Qual è il mio rendimento?", exit: "Quanto riceverei all’uscita?", improve: "Quale cambiamento migliorerebbe di più i numeri?" },
  p: { runway: "Quanto tempo meu dinheiro vai durar?", share: "Que parte da empresa eu terei?", burn: "Quanto eu gasto por mês?", profit: "Estou tendo lucro?", cash: "Até onde meu caixa vai cair?", even: "Quanto preciso vender para cobrir os custos?", worth: "Quanto valem meus investimentos?", returns: "Qual é o meu retorno?", exit: "Quanto eu receberia na saída?", improve: "Que mudança melhoraria mais meus números?" },
  j: { runway: "現金はどのくらいもちますか？", share: "私の持分はどのくらいになりますか？", burn: "毎月いくら使っていますか？", profit: "利益は出ていますか？", cash: "現金はどこまで減りますか？", even: "費用をまかなうにはどれだけ売る必要がありますか？", worth: "投資の価値はいくらですか？", returns: "利回りはどのくらいですか？", exit: "売却時にいくら受け取れますか？", improve: "何を変えると一番改善しますか？" },
  z: { runway: "我的资金可以用多久？", share: "我会拥有公司多少股份？", burn: "我每个月花多少钱？", profit: "我赚钱了吗？", cash: "我的现金最低会到多少？", even: "我要卖多少才能覆盖支出？", worth: "我的投资值多少钱？", returns: "我的回报率是多少？", exit: "退出时我可以收到多少？", improve: "哪个变化最能改善我的数字？" },
};
export const question = (topic: Topic, lang: Lang): string => ASK[lang][topic];

/** Words that point to each topic, in every language. Whole phrases count for more than single words. */
const HINTS: Record<Topic, string[]> = {
  runway: ["runway", "cash last", "money last", "run out", "how long", "रनवे", "कितने महीने", "चलेगा", "पैसा कितने", "कब तक", "dinero dura", "durará", "argent dure", "durera", "combien de temps", "soldi dur", "dureranno", "vai durar", "dinheiro dura", "quanto tempo", "もちます", "もつ", "なくな", "どのくらいもち", "用多久", "多久", "跑道"],
  share: ["own", "ownership", "dilut", "share of", "stake", "equity", "cap table", "हिस्सेदारी", "हिस्सा", "डाइल्यू", "मालिक", "parte de la empresa", "participaci", "dilu", "part de l", "quota", "parte da empresa", "持分", "希薄", "株", "股份", "稀释", "股权"],
  burn: ["burn", "spend", "expenses", "खर्च कर", "हर महीने कितना", "gasto", "dépens", "spendo", "使って", "支出", "花多少", "花钱"],
  profit: ["profit", "making money", "earn", "मुनाफ", "लाभ", "कमाई", "beneficio", "ganancia", "bénéfice", "utile", "utili", "guadagn", "lucro", "利益", "もうか", "利润", "赚钱"],
  cash: ["how low", "lowest", "cash get", "how much cash", "नकद", "caja", "trésorerie", "liquidità", "caixa", "どこまで減", "現金はいくら", "最低", "现金"],
  even: ["break even", "break-even", "must i sell", "cover my costs", "बिक्री चाहिए", "खर्च निकाल", "ब्रेक", "cubrir gastos", "debo vender", "couvrir", "dois-je vendre", "coprire", "devo vendere", "cobrir", "preciso vender", "まかなう", "損益分岐", "覆盖", "卖多少", "盈亏平衡"],
  worth: ["worth", "value of", "portfolio", "investments", "कीमत", "मूल्य", "valen", "inversiones", "valent", "investissements", "valgono", "investimenti", "valem", "investimentos", "投資の価値", "値多少", "投资值", "价值"],
  returns: ["return", "irr", "moic", "yield", "रिटर्न", "मुनाफा कितना", "rentabilidad", "rendement", "rendimento", "retorno", "利回り", "リターン", "回报"],
  exit: ["exit", "receive", "acquisition", "sell the company", "एग्जिट", "मिलेगा", "recibir", "venta", "sortie", "recevr", "uscita", "ricever", "saída", "receber", "売却", "受け取", "退出", "收到"],
  improve: ["improve", "better", "change my numbers", "change most", "grow", "extend", "सुधार", "बेहतर", "बढ़ा", "mejor", "amélior", "miglior", "melhor", "改善", "良く", "提高"],
};
/** Drops accents and vowel signs, so small spelling slips in a spoken question still match. */
const norm = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' -]+/gu, " ").replace(/\s+/g, " ").trim();

/** The topic a question is about, or null when finxan can't answer it alone. A question with its own numbers is a what-if, which needs an AI. */
export function topicOf(text: string, role: RoleData["role"]): Topic | null {
  const q = norm(text);
  if (!q || /\d/.test(q)) return null;
  let best: Topic | null = null, top = 0;
  for (const t of TOPICS[role]) {
    const score = HINTS[t].map(norm).filter((h) => (/^[a-z]{1,4}$/.test(h) ? new RegExp(`\\b${h}\\b`).test(q) : h.length > 1 && q.includes(h))).reduce((n, h) => n + h.length * (/[぀-ヿ一-鿿]/.test(h) ? 3 : 1), 0);
    if (score > top) { best = t; top = score; }
  }
  return best;
}

export interface Instant { text: string; calculations: Calc[]; topic: Topic | null }

export function instant(w: RoleData, topic: Topic | null, lang: Lang): Instant {
  const words = T[lang];
  const say = (key: Say, ...calculations: Calc[]): Instant => {
    const parts = calculations.map((c) => tell(c.value, lang));
    return parts.some((p) => p === null) ? { text: words.more, calculations: [], topic } : { text: words[key].replace(/\{(\d)\}/g, (_, i) => parts[+i]!), calculations, topic };
  };
  const as = (c: Calc, label: string): Calc => ({ ...c, label });
  const plus = (v: string, by: number) => new D(/^-?\d+(\.\d+)?$/.test(v) ? v : 0).plus(by).toFixed();
  if (!topic) return { text: words.other, calculations: [], topic };
  if (w.role === "founder") {
    const r = founderModel(w.data, w.plan, w.currency);
    const scaled = (k: "revenue" | "expenses", by: string) => /^\d+(\.\d+)?$/.test(w.data[k].amount) ? { ...w.data, [k]: { ...w.data[k], amount: new D(w.data[k].amount).times(by).toFixed(), source: "assumed" as const } } : w.data;
    if (topic === "runway") return say("runway", as(r.today.runway, "Runway today"), as(r.plan.runway, "Runway with plan"));
    if (topic === "share") return r.round && +w.plan.raise > 0 ? say("share", r.ownershipNow, r.ownershipAfter, r.round.investorPct) : say("alone", r.ownershipNow);
    if (topic === "burn") { const [a, b] = [r.today.netBurn, r.plan.netBurn]; return a.value.kind === "status" && a.value.code === "not-burning" ? { text: words.same, calculations: [a], topic } : b.value.kind === "money" ? say("burn", as(a, "Net burn today"), as(b, "Net burn with plan")) : { text: words.more, calculations: [], topic }; }
    return say("improve", as(founderModel(scaled("revenue", "1.1"), w.plan, w.currency).plan.runway, "Runway with 10% more revenue"), as(founderModel(scaled("expenses", "0.9"), w.plan, w.currency).plan.runway, "Runway with 10% lower costs"), as(r.plan.runway, "Runway with plan"));
  }
  if (w.role === "owner") {
    const r = ownerModel(w.data, w.plan, w.currency), plan = (p: Partial<typeof w.plan>) => ownerModel(w.data, { ...w.plan, ...p }, w.currency).plan.profit;
    if (topic === "profit") return say("profit", as(r.today.profit, "Profit today"), as(r.plan.profit, "Profit with plan"));
    if (topic === "cash") return say("cash", r.cash, as(r.plan.lowest, "Lowest cash with plan"));
    if (topic === "even") return w.simple ? { text: words.more, calculations: [], topic } : say("even", as(r.today.breakEven, "Break-even today"), as(r.plan.breakEven, "Break-even with plan"));
    return say("sales", as(plan({ volumePct: plus(w.plan.volumePct, 10) }), "Profit with 10% more sales"), as(plan({ pricePct: plus(w.plan.pricePct, 5) }), "Profit with 5% higher prices"), as(r.plan.profit, "Profit with plan"));
  }
  const model = (p: Partial<typeof w.plan> = {}) => investorModel(w.data.holdings, { ...w.plan, ...p }, w.data.asOf, w.currency), r = model();
  if (topic === "worth") return say("worth", r.value, r.invested, r.estimated, r.realised);
  if (topic === "returns") return say("returns", r.moic, r.irr);
  if (topic === "exit") return say("exit", r.exit.proceeds, as(r.exit.moic, "MOIC at exit"));
  return say("dilute", as(model({ dilutionPct: "0" }).exit.proceeds, "Total with no dilution"), as(model({ dilutionPct: "40" }).exit.proceeds, "Total with 40% dilution"), as(r.exit.proceeds, "Total with plan"));
}
