// 랜딩페이지 체험판 전용 가상 자료. 실제 사용자 자료가 아니며 저장소(Tauri)를 건드리지 않습니다.
import { todayKey } from '../lib/dateUtils.js';

/** @param {number} days 오늘에서 며칠 뒤(음수면 지난 날) */
export function dayFromToday(days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return todayKey(d);
}

/** 선생님의 실제 하루와 비슷한 할 일. 마감일 다섯 단계(지난 날·오늘·3일 안·7일 안·그 뒤)가 모두 보이게 고릅니다. */
export function demoTodos() {
  return [
    { id: 'd1', text: '현장체험학습 동의서 걷기', completed: false, deadline: dayFromToday(-1) },
    { id: 'd2', text: '학부모 상담 주간 안내문 보내기', completed: false, deadline: dayFromToday(0) },
    { id: 'd3', text: '수학 단원평가 채점하기', completed: false, deadline: dayFromToday(2) },
    { id: 'd4', text: '학예회 음원 최종 점검', completed: false, deadline: dayFromToday(6) },
    { id: 'd5', text: '교실 화분 물 주기', completed: false, deadline: dayFromToday(12) },
    { id: 'd6', text: '2학기 학급 문집 원고 모으기', completed: false, deadline: '' },
  ];
}

export function demoArchived() {
  return [
    { id: 'a1', text: '방과후 신청서 제출', completed: true, deadline: dayFromToday(-3) },
    { id: 'a2', text: '교실 게시판 바꾸기', completed: true, deadline: '' },
  ];
}

export const DEMO_NOTES = '<div>내일 체육복 꼭 챙기기</div><div>복사실 예약 3교시</div>';

/** 뽑기·모둠·투표·자리 배치가 쓰는 가상 학급(이름은 지어낸 이름). */
export const DEMO_CLASS_NAME = '체험 · 햇살반';
export const DEMO_STUDENTS = ['김하늘', '이서준', '박다온', '최지우', '정유나', '강도윤', '윤서아', '장시우', '임수아', '한주원', '오지안', '서하준', '신예린', '권민재', '황나은', '안건우', '송이서', '류현우', '전소율', '홍우진', '문채원', '양도현', '배서윤', '백시윤'];
