/**
 * 任務資料（資料驅動）。每個任務必須有 8 格 meta：
 * 進入條件／場地／玩家動詞／失敗條件／成功條件／獎勵／後果／第二解法
 *
 * 步驟類型：
 *  goto    {x,z,r,text,foot?}            前往
 *  hold    {x,z,r,secs,text}             在範圍內長按 F
 *  kill    {team,spawn:[[x,z]..],hp,text} 消滅敵人
 *  driveTo {x,z,r,time,car?,chasers?,heat?,text} 駕車前往（限時、追兵）
 */
export const MISSIONS = [
  {
    id: "S1",
    title: "葵涌交收",
    city: "香港",
    place: "pier",
    requires: [],
    meta: {
      進入條件: "於葵涌貨櫃碼頭按 E 接任務（序章）",
      場地: "葵涌貨櫃碼頭第 8 泊位（雨夜、貨櫃陣）",
      玩家動詞: "步行、接收物資、射擊／近戰",
      失敗條件: "HP 歸零（掛咗）",
      成功條件: "取得冷錢包並消滅 4 名黑衣武裝",
      獎勵: "HK$3,000 ＋ 槍法經驗 ＋ 聲望 +5",
      後果: "東星太子發出黑吃黑通緝，解鎖 S2",
      第二解法: "利用貨櫃掩體逐個擊破，或駕車輾壓（會引來注意）",
    },
    steps: [
      { t: "goto", x: -210, z: 120, r: 7, text: "前往 8 號泊位交收點", foot: false },
      { t: "hold", x: -210, z: 120, r: 7, secs: 3, text: "長按 F 接收冷錢包" },
      {
        t: "kill",
        team: "傭兵",
        spawn: [[-222, 108], [-198, 108], [-222, 132], [-198, 132]],
        hp: 70,
        text: "黑衣武裝伏擊！消滅所有敵人",
      },
    ],
    reward: { money: 3000, xp: { shooting: 60, strength: 20 }, respect: 5 },
  },
  {
    id: "S2",
    title: "漆咸道突圍",
    city: "香港",
    place: "pier",
    requires: ["S1"],
    meta: {
      進入條件: "完成 S1，於碼頭按 E",
      場地: "葵涌 → 漆咸道 → 紅磡海底隧道入口",
      玩家動詞: "駕駛、甩尾、避開追兵、甩警",
      失敗條件: "座駕報廢／HP 歸零／超時",
      成功條件: "限時內駕車抵達紅磡海底隧道入口",
      獎勵: "HK$8,000 ＋ 駕駛經驗 ＋ 聲望 +10",
      後果: "冷錢包落入手中，太子加碼懸賞",
      第二解法: "棄車改乘直升機直飛（機場）或先甩警再潛行入隧道",
    },
    steps: [
      {
        t: "driveTo",
        x: -60,
        z: -120,
        r: 14,
        time: 110,
        car: { x: -205, z: 100, heading: 0 },
        chasers: 3,
        heat: 65,
        text: "上車「夜狼 R34」，甩開黑色 SUV，趕往紅磡海底隧道",
      },
    ],
    reward: { money: 8000, xp: { driving: 150 }, respect: 10 },
  },
];
