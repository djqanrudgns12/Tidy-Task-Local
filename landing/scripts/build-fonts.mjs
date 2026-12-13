import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import { renderHomeMarkup } from './home-markup.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(landingRoot, '..');
const appFontsDir = path.join(repoRoot, 'src/assets/fonts');
const localFontsDir = path.join(landingRoot, 'src/assets/fonts');
const outDir = path.join(landingRoot, 'src/generated/fonts');

// 자주 쓰는 기본 한글 음절(KS X 1001 고빈도 + 교실/업무/릴리스 노트 필수 글자)
const CORE_ASCII =
  ' !\"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  '·—–…→←↑↓↗✓✕×±°★☆✦♥♡◆◇■□●○▲▼▶⏸★※「」『』【】〈〉《》“”‘’©®™₩€$';

const CLASSROOM_COMMON_KO =
  '가각간갈감갑값갓강갖같개객갱거건걸검겁것게겨격견결겸겹경곁계고곡곤골곰곱곳공과관광괴교구국군굴굼굽굿궁권귀규균그극근글금급긋긍기긴길김깃깊' +
  '까깎깐깔깜깝깡깨꺼꺾껌껍껏께껴꼬꼭꼴꼼꼽꽂꽃꽉꾀꾸꿀꿈꿉꿋꿍뀌끄끈끊끌끓끔끗끝끼낌' +
  '나낙난날남납낫낭낮낯내냉냐냥너넉넌널넓넘넛넣네녀녁년념녕노녹논놀놈농높놓뇌뇨누눈눌눕뉴느늑는늘늙능늦늬니닉닌닐님' +
  '다닥단닫달닭닮담답닷당닿대댁댐더덕던덜덤덥덧덩덮데뎌도독돈돌돕동돛돼되두둑둔둘둠둡둥뒤뒷드득든듣들듬듯등디딕딘딜딤딩딧' +
  '따딱딴딸땀땅때땜떠떡떤떨떪떰떱떻떼또똑똘똥뚜뚝뚫뚱뛰뜨뜩뜬뜯뜰뜸뜻띄띠' +
  '라락란랄람랍랑래랭략량러럭런럴럼럽럿렁레려력련렬렴렵령례로록론롤롬롭롱뢰료루룩룬룰룸룹룽류륙률륭르륵른를름릇릉리릭린릴림립링' +
  '마막만많말맑맘맙맛망맞맡매맥맨맵맺머먹먼멀멈멋멍메며면멸명몇모목몬몰몸몹못몽묘무묵묶문묻물뭄뭇뭉뭐뭔뭘뮤므미믹민믿밀밈밍및밑' +
  '바박밖반받발밝밟밤밥방밭배백뱀뱃뱉버번벌범법벗베벼벽변별볍병볕보복볶본볼봄봇봉봐뵈뵤부북분불붉붐붓붕붙뷰브블비빅빈빌빔빗빚빛' +
  '빠빡빤빨밤빵빼뺨뻐뻑뻔뻗뻘뻠뼈뽀뽑뽕뿌뿐뿔뿜쁘쁨삐' +
  '사삭산살삶삼삽삿상샅새색샌샘생서석섞선설섬섭섯성세셔션소속손솔솜솟송쇄쇠쇼수숙순술숨숫숭숲쉬쉽슈스슨슬슴습승시식신실심십싱싶' +
  '싸싹싼쌀쌈쌍쌓쌔써썩썬썰썸썹쎄쏘쏙쏜쏟쏠쏴쐬쑤쑥쓰쓴쓸씀씌씨씩씬씹' +
  '아악안앉않알앓암압앗앙앞애액앤야약얀얄얇양얕얘어억언얹얻얼엄업없엇엉엌엎에엔엘여역연열엷염엽엿영옆예옛오옥온올옮옳옴옵옷옹와완왕왜외요욕용우욱운울움웃웅워원월웨위유육율융으은을음읍응의이익인일읽잃임입잇있잉잊잎' +
  '자작잔잖잘잠잡잣장잦재쟁저적전절젊점접젓정젖제져조족존졸좀좁종좋좌죄주죽준줄줌줍중쥐즈즉즌즐즘증지직진질짐집짓징짙짚' +
  '짜짝짠짤짧짬짱째쩌쩍쩐쩔쩜쪽쫓쭈쭉찌찍찐찔찜찡찢' +
  '차착찬찮찰참창찾채책챙처척천철첨첩첫청체쳐초촉촌총촬최추축춘출춤춥춧충취츠측층치칙친칠침칩칭' +
  '카칵칸칼캄캉캐캠커컨컬컴컵컷케켜코콜콤콩쾌쿠쿨쿵퀴크큰클큼키킥킨킬킴킹' +
  '타탁탄탈탐탑탓탕태택탤터턱턴털텀텁텅테텐텨토톡톤톨통퇴투툭툰툴툼퉁튀튜트특튼튿틀틈티틱틴틸팀팅' +
  '파팍판팔팜팝팟팡패팩팬퍼퍽펀펄펌펍페펴편펼평폐포폭폰폴폼퐁표푸푹푼풀품풍퓨프플픔피픽핀필핌핑' +
  '하학한할함합핫항해핵핸햄햇행향허헌헐험헛헤혀혁현혈혐협형혜호혹혼홀홈홉홍화확환활황회획횟효후훅훈훌훔훗훙훤훼휘휴흉흐흑흔흘흙흠흡흥흩희흰히힘';

// 손글씨 포인트(카페24 쑥쑥)는 class="t-hand" 요소의 글자만 담는다(페이지 다섯 곳 이하 · 수 KB).
// CSS content로 넣는 손글씨 문구(home.css의 .tasks.is-all-done::after)도 여기 적어 글자가 빠지지 않게 한다.
const HAND_SEED = '찰떡쌤직접눌러보세요여기를오늘도수고했어요0123456789!?.,~♥ ' + '다 해 보셨어요. 이제 PC에서 설치해 보세요!';

async function collectLandingChars() {
  const dirs = [
    landingRoot,
    path.join(landingRoot, 'src'),
    path.join(landingRoot, 'privacy'),
    path.join(landingRoot, 'guides'),
  ];
  const chars = new Set([...CORE_ASCII, ...CLASSROOM_COMMON_KO]);

  async function walk(dir) {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      // .web-demo(체험판 빌드 결과) 같은 숨은 폴더는 앱 번들이라 훑지 않는다
      if (ent.name.startsWith('.') || ent.name === 'node_modules' || ent.name === 'dist' || ent.name === 'generated' || ent.name === 'public') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(full);
      } else if (/\.(html|js|mjs|svelte|css|json)$/.test(ent.name)) {
        const text = await fs.readFile(full, 'utf8');
        for (const ch of text) chars.add(ch);
      }
    }
  }
  for (const d of dirs) await walk(d);
  // 빌드 때 앱 자료에서 만드는 마크업(테마 이름 · 글꼴 이름 · 교실 도구 설명 · 설치 단계)의 글자도 담는다
  for (const markup of Object.values(renderHomeMarkup())) {
    for (const ch of markup) chars.add(ch);
  }
  return [...chars].join('');
}

async function collectHandChars() {
  const chars = new Set([...HAND_SEED]);
  const files = [
    'index.html', '404.html', 'privacy/index.html', 'features/index.html', 'guides/index.html',
    'guides/memo-dday/index.html', 'guides/classroom-toolkit/index.html', 'guides/install-update/index.html',
    'guides/troubleshooting/index.html',
  ];
  for (const rel of files) {
    let html = '';
    try {
      html = await fs.readFile(path.join(landingRoot, rel), 'utf8');
    } catch {
      continue;
    }
    // 손글씨 요소 안에 <br> 같은 태그가 있어도 닫는 태그까지의 글자를 모두 모은다
    for (const m of html.matchAll(/class="[^"]*\bt-hand\b[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div|span|b|strong)>/g)) {
      for (const ch of m[1].replace(/<[^>]+>/g, '')) chars.add(ch);
    }
  }
  return [...chars].join('');
}

async function buildSubset(srcPath, destName, text) {
  const buf = await fs.readFile(srcPath);
  const sub = await subsetFont(buf, text, { targetFormat: 'woff2' });
  const destPath = path.join(outDir, destName);
  await fs.writeFile(destPath, sub);
  return { destName, kb: Math.round((sub.length / 1024) * 10) / 10 };
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  const allChars = await collectLandingChars();
  const handChars = await collectHandChars();

  // IBM Plex Mono(이미 숫자·영문 서브셋, SIL OFL 1.1) 그대로 복사
  await fs.copyFile(
    path.join(localFontsDir, 'IBMPlexMono-500.woff2'),
    path.join(outDir, 'IBMPlexMono-500.woff2'),
  );

  // 목소리 넷 — 모두 SIL OFL 1.1(수정·서브셋·웹 배포 허용, 판매 금지). FONT-LICENSES.md 참고.
  const jobs = [
    [path.join(appFontsDir, 'Paperlogy-7Bold.woff2'), 'Paperlogy-7Bold.woff2', allChars],
    [path.join(appFontsDir, 'Paperlogy-8ExtraBold.woff2'), 'Paperlogy-8ExtraBold.woff2', allChars],
    [path.join(appFontsDir, 'Freesentation-4Regular.woff2'), 'Freesentation-4Regular.woff2', allChars],
    [path.join(appFontsDir, 'Freesentation-6SemiBold.woff2'), 'Freesentation-6SemiBold.woff2', allChars],
    [path.join(appFontsDir, 'Cafe24Ssukssuk.woff2'), 'hand-ssukssuk.woff2', handChars],
  ];

  const results = [];
  for (const [src, dest, chars] of jobs) {
    results.push(await buildSubset(src, dest, chars));
  }

  const totalKb = results.reduce((s, r) => s + r.kb, 0) + 15;
  console.log(`Built ${results.length + 1} SIL OFL font subsets (total ~${Math.round(totalKb)} KB):`);
  for (const r of results) {
    console.log(`  - ${r.destName}: ${r.kb} KB`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
