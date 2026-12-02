/* ToDoDeck - ジャンル定義 & カードデータ (全70種: 7ジャンル×N5/R3/SR2) */
'use strict';

const GENRES = {
  chores:  { name: '家事・掃除',      color: '#D9B98C', colorSoft: '#F0E4D0' },
  study:   { name: '勉強・学習',      color: '#9CAF88', colorSoft: '#E4EBDC' },
  work:    { name: '仕事・作業',      color: '#8FA8BF', colorSoft: '#DEE8F0' },
  health:  { name: '運動・健康',      color: '#C77B5A', colorSoft: '#F3DDD2' },
  selfcare:{ name: '自分磨き・休息',  color: '#D2A0A8', colorSoft: '#F3E2E4' },
  hobby:   { name: '趣味',            color: '#A693C0', colorSoft: '#E8E1F0' },
  kids:    { name: '育児',            color: '#E3C567', colorSoft: '#F7EEDA' }
};
const GENRE_KEYS = Object.keys(GENRES);
const PACK_COST = 100;

/* レアリティごとの排出率と変換レート */
const RARITY_RATE = { N: 0.70, R: 0.25, SR: 0.05 };
const CONVERT_RATE = { N: 10, R: 30, SR: 100 };

/*
 * カードデータ形式:
 * { id, genre, rarity, animal, name, act, msg }
 * id は "ジャンル-レアリティ-番号"。将来の拡張(90種/120種)に備え、
 * 抽選ロジックは cards.js のデータを参照するだけで独立している。
 */
const CARDS = [
  /* ===== 家事・掃除 (chores) ===== */
  { id: 'chores-N1', genre: 'chores', rarity: 'N', animal: 'cat',     name: 'ミミ',   act: 'テーブルふき猫',   msg: '小さなひと手間が、心地よい毎日をつくるよ。', img: 'img/cards/TD001_front.png', imgBack: 'img/cards/TD001_back.png' },
  { id: 'chores-N2', genre: 'chores', rarity: 'N', animal: 'dog',     name: 'ポポ',   act: 'せんたく犬',       msg: 'ひとつずつ片づければ、ちゃんと前に進めるよ。', img: 'img/cards/TD002_front.png', imgBack: 'img/cards/TD002_back.png' },
  { id: 'chores-N3', genre: 'chores', rarity: 'N', animal: 'bear',     name: 'クル',   act: 'かたづけくま',     msg: '片付いた部屋は、心も整理できた証拠。今日はゆっくり休もう。' },
  { id: 'chores-N4', genre: 'chores', rarity: 'N', animal: 'hedgehog', name: 'ハリィ', act: 'おそうじハリネズミ', msg: 'お部屋が整うと、気持ちもすっきり整うね。', img: 'img/cards/TD003_front.png', imgBack: 'img/cards/TD003_back.png' },
  { id: 'chores-N5', genre: 'chores', rarity: 'N', animal: 'bird',     name: 'ピッ',   act: 'お買い物小鳥',     msg: '買い物かごの中は、明日への準備。あなたの気配りが家族を守ってるよ。' },
  { id: 'chores-R1', genre: 'chores', rarity: 'R', animal: 'cat',      name: 'ミルク', act: 'お料理猫',         msg: 'キッチンからいい匂い。作った人が一番はじめに食べられない、それくらいがんばったね。' },
  { id: 'chores-R2', genre: 'chores', rarity: 'R', animal: 'fox',      name: 'きなこ', act: 'おせいたち狐',     msg: 'ぴかぴかの窓から差し込む光。掃除の魔力で、明日の朝がちょっと楽しみ。' },
  { id: 'chores-R3', genre: 'chores', rarity: 'R', animal: 'squirrel', name: 'はち',   act: 'そうじきリス',     msg: 'ぐるぐる走ってすっきり。終わったあとの自由時間は、がんばった人の特権だよ。' },
  { id: 'chores-SR1', genre: 'chores', rarity: 'SR', animal: 'hedgehog', name: 'すず',  act: '大掃除はりねずみ', msg: '昨日より少しずつ、家も心も整っていく。あなたの丁寧な毎日が、ここにある。' },
  { id: 'chores-SR2', genre: 'chores', rarity: 'SR', animal: 'panda',   name: 'まめじ', act: '御用聞きパンダ',   msg: '今日も家じゅうを支えてくれてありがとう。あなたがいるから、ここがいえになるんだ。' },

  /* ===== 勉強・学習 (study) ===== */
  { id: 'study-N1', genre: 'study', rarity: 'N', animal: 'rabbit',   name: 'ポポ',   act: '読書うさぎ',     msg: '読み終えたページのぶんだけ、世界が少し広がった。今日もよくがんばったね。' },
  { id: 'study-N2', genre: 'study', rarity: 'N', animal: 'owl',      name: 'フク',   act: '夜ふかしふくろう', msg: '夜の静けさは学びの味方。あと少しだけ、目の前の一歩を信じてみて。' },
  { id: 'study-N3', genre: 'study', rarity: 'N', animal: 'cat',      name: 'ミミ',   act: 'ことば猫',       msg: '覚えた単語が一つ増えるたび、あなたの世界はひろがる。素直に嬉しいね。' },
  { id: 'study-N4', genre: 'study', rarity: 'N', animal: 'mouse',    name: 'チュー', act: 'ノートとるねずみ', msg: '書いたノートは、未来の自分へのプレゼント。丁寧な積み重ねが力になるよ。' },
  { id: 'study-N5', genre: 'study', rarity: 'N', animal: 'sheep',    name: 'モモ',   act: 'まなびひつじ',   msg: '今日わからなかったことは、明日わかるかもしれない。恥ずかしくなんてないよ。' },
  { id: 'study-R1', genre: 'study', rarity: 'R', animal: 'fox',      name: 'きなこ', act: '資格挑戦狐',     msg: '続けてきた日数が、確実に実力になってる。試験の日も、あなたを味方に思うよ。' },
  { id: 'study-R2', genre: 'study', rarity: 'R', animal: 'penguin',  name: 'ペン',   act: 'えいごペンギン', msg: '口ずさむ外国語がすいすい出る日がくる。今の復習は、その日の下ごしらえ。' },
  { id: 'study-R3', genre: 'study', rarity: 'R', animal: 'hedgehog', name: 'ハリ',   act: '問題集はりねずみ', msg: '解けなかった問題こそ、宝物。次に会えたとき、絶対に勝てるようにしよう。' },
  { id: 'study-SR1', genre: 'study', rarity: 'SR', animal: 'owl',    name: 'ソラ',   act: '司書ふくろう',   msg: '積み上げた本の高さは、積み上げた努力の高さ。あなたの学びは、必ず誰かを照らす。' },
  { id: 'study-SR2', genre: 'study', rarity: 'SR', animal: 'monkey', name: 'ルキ',   act: '試験前さる',     msg: 'ここまで詰めてきた学びは、あなたの財産。落ち着いて、いつもの自分のペースで。' },

  /* ===== 仕事・作業 (work) ===== */
  { id: 'work-N1', genre: 'work', rarity: 'N', animal: 'raccoon', name: 'コロ',   act: '書類狸',         msg: '書類が一枚減ったら、仕事も一つ減ったね。手を動かした自分、えらかった。' },
  { id: 'work-N2', genre: 'work', rarity: 'N', animal: 'bird',    name: 'チイ',   act: 'メール小鳥',     msg: '返信を飛ばして、用件は伝わった。小さなやりとりの積み重ねが信頼になるよ。' },
  { id: 'work-N3', genre: 'work', rarity: 'N', animal: 'mouse',   name: 'チュー', act: 'データねずみ',   msg: 'ぐちゃぐちゃだった数字が、きれいに並んだ。整理できた自分も、きれいに並んでる。' },
  { id: 'work-N4', genre: 'work', rarity: 'N', animal: 'dog',     name: 'マル',   act: '事務作業犬',     msg: '淡々とこなす毎日こそ、仕事の土台。地味な作業をいとわないあなたが得意だね。' },
  { id: 'work-N5', genre: 'work', rarity: 'N', animal: 'sheep',   name: 'モモ',   act: 'じゅんびひつじ', msg: '前日のがんばりが、次の朝の余裕になる。準備を終えたら、ゆっくり眠って。' },
  { id: 'work-R1', genre: 'work', rarity: 'R', animal: 'cat',     name: 'シロ',   act: '資料作成猫',     msg: '一枚の資料に、あなたの丁寧さがあらわれてる。受け取る人はちゃんと感じてるよ。' },
  { id: 'work-R2', genre: 'work', rarity: 'R', animal: 'beaver',  name: 'ダム',   act: '大工ビーバー',   msg: '一つずつ木を運ぶ、あなたは現場の頼れる大工。今日も任せてよかったと思わせる丁寧さ。' },
  { id: 'work-R3', genre: 'work', rarity: 'R', animal: 'penguin', name: 'ペン',   act: '残業ペンギン',   msg: 'がんばりすぎた日は、終わったらスッと切り替えて。明日のあなたを大切にね。' },
  { id: 'work-SR1', genre: 'work', rarity: 'SR', animal: 'bear',  name: 'ゴン',   act: 'プロジェクトくま', msg: '巨大な仕事も、あなたの手のなか。ひとつにまとめる力を、みんなが信じてる。' },
  { id: 'work-SR2', genre: 'work', rarity: 'SR', animal: 'deer',  name: 'ノエ',   act: '書き上げしか',   msg: '書き上がった瞬間の静けさ、うんと味わって。あなたの文章は、ちゃんと届く力を持ってる。' },

  /* ===== 運動・健康 (health) ===== */
  { id: 'health-N1', genre: 'health', rarity: 'N', animal: 'dog',      name: 'マル',   act: 'お散歩犬',       msg: '一歩ずつ歩いたぶんだけ、心と体がほぐれた。今日の散歩、とても上出来。' },
  { id: 'health-N2', genre: 'health', rarity: 'N', animal: 'rabbit',   name: 'ルナ',   act: 'ストレッチうさぎ', msg: 'のび〜っと伸びたら、体も心もふんわり。よく伸ばした自分に、ごほうびの深呼吸を。' },
  { id: 'health-N3', genre: 'health', rarity: 'N', animal: 'cat',      name: 'ミミ',   act: 'ラジオ体操猫',   msg: '毎日の一体操が、未来の元気のもと。今日も体を動かせたこと、大きく育つよ。' },
  { id: 'health-N4', genre: 'health', rarity: 'N', animal: 'hamster',  name: 'コロ',   act: '自転車ハムスター', msg: '車輪ぐるぐる、風もぐるぐる。動いた日の睡眠は、特別おいしいんだよ。' },
  { id: 'health-N5', genre: 'health', rarity: 'N', animal: 'frog',     name: 'ケロ',   act: '早寝かえる',     msg: '今日も早く寝てえらい。眠りの質が、明日のあなたの元気を決めるんだから。' },
  { id: 'health-R1', genre: 'health', rarity: 'R', animal: 'deer',     name: 'ノエ',   act: 'ジョギングしか', msg: 'ペース配分は、あなたの得意技。休まず走れた日も、休んだ日も、どちらもえらい。' },
  { id: 'health-R2', genre: 'health', rarity: 'R', animal: 'bear',     name: 'ゴン',   act: '筋トレくま',     msg: '重い負荷も、あなたは平気な顔。見えないところで、体はちゃんと強くなってる。' },
  { id: 'health-R3', genre: 'health', rarity: 'R', animal: 'monkey',   name: 'ルキ',   act: '山登りさる',     msg: '坂道も、あなたにはちょうどいいチャレンジ。登ったぶん、見える景色がちがう。' },
  { id: 'health-SR1', genre: 'health', rarity: 'SR', animal: 'horse', name: 'ヒカリ', act: 'マラソン馬',     msg: '続けられる人が、いつかきっと強い。あなたの毎日は、もう立派な記録なんだよ。' },
  { id: 'health-SR2', genre: 'health', rarity: 'SR', animal: 'penguin', name: 'ペン', act: '水泳ペンギン',   msg: '水の中の自由、今日も体験できたね。体を動かす喜びを、ずっと持ち続けて。' },

  /* ===== 自分磨き・休息 (selfcare) ===== */
  { id: 'selfcare-N1', genre: 'selfcare', rarity: 'N', animal: 'cat',     name: 'ミミ',   act: '日記猫',         msg: '書いた日記は、今日のあなたへの手紙。素直な気持ちを、ちゃんと残せたね。' },
  { id: 'selfcare-N2', genre: 'selfcare', rarity: 'N', animal: 'rabbit',  name: 'ルナ',   act: 'スキンケアうさぎ', msg: 'すべすべのほっぺは、あなたへの小さなごほうび。ていねいに、続いてます。' },
  { id: 'selfcare-N3', genre: 'selfcare', rarity: 'N', animal: 'sloth',   name: 'ノン',   act: 'おひるねなまけもの', msg: '休むことは、がんばること。ゆっくり休んだ日のあなたは、誰より賢いんだよ。' },
  { id: 'selfcare-N4', genre: 'selfcare', rarity: 'N', animal: 'sheep',   name: 'モモ',   act: '読書ひつじ',     msg: '心地いい物語に、少しだけ溶け込んで。あなたの休息の時間を守れてえらい。' },
  { id: 'selfcare-N5', genre: 'selfcare', rarity: 'N', animal: 'bird',    name: 'ピッ',   act: '入浴小鳥',       msg: 'お風呂でちいさくなる幸せ。体も心もあったまったら、もう一仕事がんばれるよ。' },
  { id: 'selfcare-R1', genre: 'selfcare', rarity: 'R', animal: 'fox',     name: 'きなこ', act: 'おしゃれ狐',     msg: '身支度を整えると、心も少しおしゃれになる。外に出るあなたの自信を、全部応援してる。' },
  { id: 'selfcare-R2', genre: 'selfcare', rarity: 'R', animal: 'hedgehog', name: 'ハリ', act: 'アロマはりねずみ', msg: 'いい匂いに包まれたら、肩の力も抜けていく。整える時間は、あなたの正気の時間。' },
  { id: 'selfcare-R3', genre: 'selfcare', rarity: 'R', animal: 'panda',   name: 'まめじ', act: '散歩パンダ',     msg: 'ぼんやり歩いた道に、意外な発見。目を休める日も、ちゃんと意味があるんだ。' },
  { id: 'selfcare-SR1', genre: 'selfcare', rarity: 'SR', animal: 'cat',   name: 'シロ',   act: 'ティータイム猫', msg: '自分だけの一杯で、午後がやわらかくなる。自分をいたわる人を、世界はきっと甘やかしてくれる。' },
  { id: 'selfcare-SR2', genre: 'selfcare', rarity: 'SR', animal: 'deer',  name: 'ノエ',   act: 'お風呂しか',     msg: '湯船にゆっくりひたって、今日の埃を全部落として。明日は、きっと新しい自分でいられる。' },

  /* ===== 趣味 (hobby) ===== */
  { id: 'hobby-N1', genre: 'hobby', rarity: 'N', animal: 'cat',      name: 'ミミ',   act: 'ゲーム猫',       msg: '遊びも、ちゃんと計画どおり。がんばった後のゲームは、いつもの10倍面白いね。' },
  { id: 'hobby-N2', genre: 'hobby', rarity: 'N', animal: 'rabbit',   name: 'ポポ',   act: '絵を描くうさぎ', msg: 'えんぴつの線に、あなたらしいやさしさが出てる。描けたものを、よく見せてね。' },
  { id: 'hobby-N3', genre: 'hobby', rarity: 'N', animal: 'bird',     name: 'チイ',   act: 'ハーモニカ小鳥', msg: '音が一つ揃うと、心も揃う。楽器と付き合う毎日は、ちょっと自慢していいよ。' },
  { id: 'hobby-N4', genre: 'hobby', rarity: 'N', animal: 'mouse',    name: 'チュー', act: '工作ねずみ',     msg: '作ったものは、世界に一つの宝物。上手下手より、作ったこと自体が光ってる。' },
  { id: 'hobby-N5', genre: 'hobby', rarity: 'N', animal: 'frog',     name: 'ケロ',   act: '写真爱がえる',   msg: '普通の一日も、写真にすると宝物。あなたの目線は、ちゃんとセンスがあるんだ。' },
  { id: 'hobby-R1', genre: 'hobby', rarity: 'R', animal: 'fox',      name: 'きなこ', act: 'ギター狐',       msg: '曲が一つ増えるたび、表現の幅が広がる。続けている自分を、誇りに思ってね。' },
  { id: 'hobby-R2', genre: 'hobby', rarity: 'R', animal: 'squirrel', name: 'はち',   act: '園芸リス',       msg: '植物は、ちゃんと水をあげた人に応えてくれる。手がけてきた証拠が、芽を出すよ。' },
  { id: 'hobby-R3', genre: 'hobby', rarity: 'R', animal: 'penguin',  name: 'ペン',   act: 'パズルペンギン', msg: 'ぴったりと嵌まった瞬間、うれしい。難問と向き合うあなたが、実は世界一カッコいい。' },
  { id: 'hobby-SR1', genre: 'hobby', rarity: 'SR', animal: 'horse',   name: 'ヒカリ', act: '劇中うま',       msg: '演じるあなたは、いつもより少し自由。趣味の時間が、あなたの世界を豊かにしてる。' },
  { id: 'hobby-SR2', genre: 'hobby', rarity: 'SR', animal: 'monkey',  name: 'ルキ',  act: '書道さる',       msg: '一文字丁寧に、書き上げたね。集中した時間が、筆先にも、心にもにじみ出てる。' },

  /* ===== 育児 (kids) ===== */
  { id: 'kids-N1', genre: 'kids', rarity: 'N', animal: 'bear',     name: 'クマコ', act: 'お弁当くま',     msg: 'かわいいお弁当には、愛がぎっしり。食べた子の笑顔が、今日のあなたへの返事だよ。' },
  { id: 'kids-N2', genre: 'kids', rarity: 'N', animal: 'rabbit',   name: 'ミル',   act: '送迎うさぎ',     msg: '送り迎えの毎日、本当にえらい。その足は、子どもの世界をぐるっと支えてる。' },
  { id: 'kids-N3', genre: 'kids', rarity: 'N', animal: 'cat',      name: 'ミミ',   act: 'お屋ね猫',       msg: '片付けた遊び場は、子どもの小さな王国。支えるあなたの工夫が、毎日を楽しくしてる。' },
  { id: 'kids-N4', genre: 'kids', rarity: 'N', animal: 'sheep',    name: 'モモ',   act: 'お話ひつじ',     msg: '眠る前のお話、子どもは大好物。あなたの声は、世界で一番のやすらぎなんだ。' },
  { id: 'kids-N5', genre: 'kids', rarity: 'N', animal: 'dog',      name: 'マル',   act: '公園犬',         msg: '公園で遊んだ笑い声、最高の栄養。一緒に走ったあなたも、ちゃんと元気になってる。' },
  { id: 'kids-R1', genre: 'kids', rarity: 'R', animal: 'panda',    name: 'まめじ', act: '宿題パンダ',     msg: '宿題を見守る姿は、未来の先生みたい。手を出さず待てるのは、あなたの強さだよ。' },
  { id: 'kids-R2', genre: 'kids', rarity: 'R', animal: 'fox',      name: 'きなこ', act: 'お稽古つれ狐',   msg: '習い事に付き添う毎日、えらい。子どもの成長は、送った時間の積み重ねなんだ。' },
  { id: 'kids-R3', genre: 'kids', rarity: 'R', animal: 'bird',     name: 'チイ',   act: 'お買い物小鳥',   msg: '子どもの好みを覚えてる、素晴らしいこと。細やかな愛情が、家じゅうにあふれてる。' },
  { id: 'kids-SR1', genre: 'kids', rarity: 'SR', animal: 'rabbit',  name: 'ミル',   act: '読み聞かせうさぎ', msg: '絵本の時間は、心の栄養。今日も素敵な時間を過ごしてね。' },
  { id: 'kids-SR2', genre: 'kids', rarity: 'SR', animal: 'deer',    name: 'ノエ',   act: '遠足おくりしか', msg: '遠足の準備、夜中までがんばったね。子どもの楽しみは、あなたの頑張りから生まれてる。' }
];

function cardsByGenre(genre) {
  return CARDS.filter((c) => c.genre === genre);
}

function cardById(id) {
  return CARDS.find((c) => c.id === id) || null;
}
