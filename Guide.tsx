import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coins,
  Pause,
  Play,
  UsersRound,
} from "lucide-react";
import { Face } from "./Face";
import { Die, HorseBoard } from "./HorseBoard";
import { FlatBoard } from "./TycoonBoard";
import { tycoonStake } from "./tycoon";
import { Picture } from "./Bonus";
import { ranks, suits } from "./cards";
import { claimTime } from "./loto";
import { stake } from "./horse";
import { maxStack, pokerLength } from "./poker";
import { dailyCap, goals, lowest } from "./shared";
import "./guide.css";

type Step = {
  title: string;
  text: ReactNode;
  // Number of pictures in the loop, and how long each one stays.
  frames: number;
  pace?: number;
  scene: (f: number) => ReactNode;
};
type Tone = "good" | "bad" | "dim" | "";

function Cards({
  list,
  tone = "",
  fan,
}: {
  // Cards such as "3♠ 10♥". A question mark is a hidden card.
  list: string;
  tone?: Tone;
  fan?: boolean;
}) {
  return (
    <div className={"gCards " + tone + (fan ? " fan" : "")}>
      {list.split(" ").map((v, i) => (
        <div key={i + v} style={{ "--i": i } as CSSProperties}>
          {v === "?" ? (
            <span className="bjBack">♠</span>
          ) : (
            <Face
              c={ranks.indexOf(v.slice(0, -1)) * 4 + suits.indexOf(v.slice(-1))}
            />
          )}
        </div>
      ))}
    </div>
  );
}
function Tag({ children, tone = "" }: { children: ReactNode; tone?: Tone }) {
  return <span className={"gTag " + tone}>{children}</span>;
}
function Row({ label, children }: { label?: ReactNode; children: ReactNode }) {
  return (
    <div className="gRow">
      {label && <small>{label}</small>}
      {children}
    </div>
  );
}
function Seats({ list }: { list: [string, string, ReactNode, Tone?][] }) {
  return (
    <div className="gSeats">
      {list.map(([face, name, note, tone = ""]) => (
        <div key={name} className={tone}>
          <span>{face}</span>
          <strong>{name}</strong>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}
function Press({ children, on }: { children: ReactNode; on?: boolean }) {
  return <span className={"gPress" + (on ? " on" : "")}>{children}</span>;
}

const cards: Step[] = [
  {
    title: "Hết bài trước là thắng",
    text: "Mỗi người nhận 13 lá. Lần lượt đánh bài ra bàn, ai hết bài đầu tiên về nhất. Những người còn lại đánh tiếp để phân hạng.",
    frames: 5,
    pace: 900,
    scene: (f) => (
      <>
        <Row label="Trên bàn">
          <Cards list={["3♠", "5♦ 5♥", "9♣", "J♠ Q♦ K♣", "2♥"][f]} key={f} />
        </Row>
        <Row label={f === 4 ? "Hết bài" : "Bài của bạn"}>
          {f === 4 ? (
            <Tag tone="good">Về nhất!</Tag>
          ) : (
            <Cards
              fan
              list={
                ["5♦ 5♥ 9♣ J♠ Q♦ K♣ 2♥", "9♣ J♠ Q♦ K♣ 2♥", "J♠ Q♦ K♣ 2♥", "2♥"][
                  f
                ]
              }
            />
          )}
        </Row>
      </>
    ),
  },
  {
    title: "Lá 3 nhỏ nhất, lá 2 lớn nhất",
    text: "Thứ tự là 3, 4, 5… J, Q, K, Át, rồi tới 2 (con heo). Cùng số thì so chất: bích, chuồn, rô, cơ.",
    frames: 2,
    pace: 2200,
    scene: (f) => (
      <>
        <Row label={f ? "Cùng số thì so chất" : "Nhỏ đến lớn"}>
          <Cards key={f} list={f ? "8♠ 8♣ 8♦ 8♥" : "3♠ 4♦ 10♣ K♥ A♠ 2♦"} />
        </Row>
        <div className="gArrow">
          <span>nhỏ</span>
          <i />
          <span>lớn</span>
        </div>
      </>
    ),
  },
  {
    title: "Những bộ được đánh",
    text: "Đánh một lá, hoặc cả bộ như trong hình. Sảnh cần từ 3 lá liên tiếp và không có lá 2. Ván đầu, người có 3♠ đi trước và phải đánh lá đó.",
    frames: 4,
    pace: 1700,
    scene: (f) => (
      <Row label={["Lá lẻ", "Đôi", "Sám", "Sảnh"][f]}>
        <Cards key={f} list={["7♦", "9♠ 9♥", "J♠ J♣ J♦", "5♠ 6♦ 7♣ 8♥"][f]} />
      </Row>
    ),
  },
  {
    title: "Đỡ bằng bộ cùng loại, lớn hơn",
    text: "Bàn đang là đôi thì bạn đánh đôi lớn hơn. Sảnh 3 lá thì đỡ bằng sảnh 3 lá có lá cao nhất lớn hơn.",
    frames: 3,
    pace: 1900,
    scene: (f) => (
      <>
        <Row label="Trên bàn">
          <Cards list="7♠ 7♦" />
        </Row>
        <Row
          label={
            <Tag tone={f === 1 ? "good" : "bad"}>
              {["Đôi nhỏ hơn", "Đôi lớn hơn, được", "Khác loại"][f]}
            </Tag>
          }
        >
          <Cards
            key={f}
            tone={f === 1 ? "good" : "bad"}
            list={["6♣ 6♥", "9♣ 9♥", "K♠ A♠ Q♠"][f]}
          />
        </Row>
      </>
    ),
  },
  {
    title: "Chặt heo",
    text: "Ba đôi thông chặt một lá 2. Tứ quý chặt một lá 2, đôi 2 và ba đôi thông. Bốn đôi thông chặt được cả tứ quý. Phải đúng lượt mới được chặt.",
    frames: 4,
    pace: 1500,
    scene: (f) => (
      <>
        <Row label="Trên bàn">
          <Cards list={f < 2 ? "2♥" : "2♠ 2♦"} tone={f % 2 ? "dim" : ""} />
        </Row>
        <Row label={f < 2 ? "Ba đôi thông" : "Tứ quý"}>
          {f % 2 ? (
            <Cards
              key={f}
              tone="good"
              list={f < 2 ? "5♠ 5♦ 6♣ 6♥ 7♠ 7♥" : "9♠ 9♣ 9♦ 9♥"}
            />
          ) : (
            <Tag>Chờ tới lượt…</Tag>
          )}
        </Row>
      </>
    ),
  },
  {
    title: "Bỏ lượt và vòng mới",
    text: "Không đỡ được thì Bỏ lượt và chờ hết vòng. Khi cả bàn đã bỏ, người đánh cuối cùng mở vòng mới bằng bộ bất kỳ. Hết giờ máy tự bỏ lượt giúp.",
    frames: 4,
    pace: 1300,
    scene: (f) => (
      <>
        <Seats
          list={[
            ["🦊", "Huy", f === 3 ? "Mở vòng mới" : "Vừa đánh K", "good"],
            ["🐼", "Hà", f > 0 ? "Bỏ lượt" : "Đang nghĩ", f > 0 ? "dim" : ""],
            ["🐯", "Minh", f > 1 ? "Bỏ lượt" : "Chờ", f > 1 ? "dim" : ""],
          ]}
        />
        <Row label="Trên bàn">
          {f === 3 ? <Cards key="new" list="4♠ 5♦ 6♣" /> : <Cards list="K♦" />}
        </Row>
      </>
    ),
  },
  {
    title: "Tới trắng, thắng ngay",
    text: "Vừa chia xong mà có một trong các tay này thì thắng luôn, mỗi người còn lại mất 4 điểm. Chủ phòng có thể tắt luật này.",
    frames: 5,
    pace: 1700,
    scene: (f) => (
      <Row
        label={
          [
            "Sảnh rồng, từ 3 đến 2",
            "Tứ quý heo",
            "Ba tứ quý",
            "Sáu đôi",
            "Năm đôi thông",
          ][f]
        }
      >
        <Cards
          fan
          key={f}
          tone="good"
          list={
            [
              "3♠ 4♦ 5♣ 6♥ 7♠ 8♦ 9♣ 10♥ J♠ Q♦ K♣ A♥ 2♠",
              "2♠ 2♣ 2♦ 2♥",
              "4♠ 4♣ 4♦ 4♥ 8♠ 8♣ 8♦ 8♥ Q♠ Q♣ Q♦ Q♥",
              "3♠ 3♦ 5♠ 5♥ 7♣ 7♦ 9♠ 9♥ J♠ J♦ K♣ K♥",
              "4♠ 4♦ 5♣ 5♥ 6♠ 6♦ 7♣ 7♥ 8♠ 8♦",
            ][f]
          }
        />
      </Row>
    ),
  },
  {
    title: "Tính điểm và xu",
    text: `Nhì, ba, tư trả 1, 2, 3 cho người nhất. Cóng (chưa đánh lá nào) −3. Thối heo đen −1, heo đỏ −2, ba đôi thông −3, tứ quý −4, bốn đôi thông −5. Xu tính đúng bằng điểm, thấp nhất ${lowest}.`,
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <Seats
        list={[
          ["🦊", "Nhất", f ? "+6 xu" : "0", f ? "good" : ""],
          ["🐼", "Nhì", f ? "−1 xu" : "0", f ? "bad" : ""],
          ["🐯", "Ba", f ? "−2 xu" : "0", f ? "bad" : ""],
          ["🐸", "Tư", f ? "−3 xu" : "0", f ? "bad" : ""],
        ]}
      />
    ),
  },
];

const ticket = [
  [4, 0, 23, 0, 41, 0, 67, 0, 85],
  [0, 12, 0, 35, 0, 58, 0, 72, 90],
  [9, 0, 27, 38, 0, 0, 61, 79, 0],
];
function Ticket({ marks, row }: { marks: number[]; row?: number }) {
  return (
    <div className="gTicket">
      {ticket.map((r, i) => (
        <div key={i} className={row === i ? "win" : ""}>
          {r.map((n, j) => (
            <span
              key={j}
              className={(n ? "" : "blank") + (marks.includes(n) ? " on" : "")}
            >
              {n || ""}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
const Ball = ({ n }: { n: number | string }) => (
  <span className="gBall" key={n}>
    {n}
  </span>
);
const loto: Step[] = [
  {
    title: "Chọn tờ lô tô",
    text: "Ở phòng chờ, mỗi người chọn 1 đến 3 tờ. Mỗi tờ tốn 1 xu, góp vào hũ chung. Nhiều tờ thì dễ trúng hơn nhưng phải dò nhanh hơn.",
    frames: 3,
    pace: 1300,
    scene: (f) => (
      <>
        <div className="gStack">
          {Array.from({ length: f + 1 }, (_, i) => (
            <div key={i} style={{ "--i": i } as CSSProperties}>
              <Ticket marks={[]} />
            </div>
          ))}
        </div>
        <Tag>
          {f + 1} tờ · {f + 1} xu
        </Tag>
      </>
    ),
  },
  {
    title: "Nghe số, chạm để đặt hạt",
    text: "Máy hò từng số từ 1 đến 90. Tờ của bạn có số đó thì chạm vào để đặt hạt, chạm lần nữa để bỏ. Máy không nhắc, nên nhớ lắng nghe.",
    frames: 4,
    pace: 1300,
    scene: (f) => {
      const n = [23, 35, 72, 58][f];
      return (
        <>
          <Ball key={n} n={n} />
          <Ticket marks={[23, 35, 72, 58].slice(0, f + 1)} />
        </>
      );
    },
  },
  {
    title: "Đủ 5 số một hàng thì Kinh!",
    text: `Đủ cả 5 số trên một hàng ngang thì bấm Kinh ngay. Người khác cũng vừa đủ hàng có ${claimTime} giây để kinh theo.`,
    frames: 4,
    pace: 1200,
    scene: (f) => (
      <>
        <Ticket
          marks={[12, 35, 58, 72, ...(f ? [90] : []), 23]}
          row={f > 1 ? 1 : undefined}
        />
        <Press on={f > 1}>{f > 2 ? "Kinh rồi!" : "Kinh!"}</Press>
      </>
    ),
  },
  {
    title: "Coi chừng kinh hụt",
    text: "Lỡ đặt hạt vào số chưa gọi mà bấm Kinh là kinh hụt, cả bàn đều thấy. Bạn phải chờ thêm 3 số nữa mới được bấm lại.",
    frames: 4,
    pace: 1300,
    scene: (f) => (
      <>
        <Ticket marks={[4, 23, 41, 67, 85]} row={undefined} />
        <Tag tone="bad">
          {f ? "Số 41 chưa gọi · chờ " + (4 - f) + " số" : "Bấm Kinh…"}
        </Tag>
      </>
    ),
  },
  {
    title: "Chia hũ xu",
    text: `Những người kinh chia đều hũ và được thêm 3 điểm. Không ai kinh thì hoàn lại xu. Ví chạm ${lowest} xu vẫn được chơi 1 tờ miễn phí.`,
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <>
        <Tag>
          <Coins size={16} /> Hũ {f ? 0 : 12} xu
        </Tag>
        <Seats
          list={[
            ["🦊", "Huy", f ? "+6 xu" : "Kinh!", "good"],
            ["🐼", "Hà", f ? "+6 xu" : "Kinh!", "good"],
            ["🐯", "Minh", "Hụt", "dim"],
          ]}
        />
      </>
    ),
  },
];

const values: Step = {
  title: "Cách tính điểm",
  text: "Lá 2 đến 10 tính đúng số ghi trên lá. J, Q, K tính 10. Át tính 1 hoặc 11, cái nào có lợi hơn cho bạn. Quá 21 điểm là quắc.",
  frames: 4,
  pace: 1700,
  scene: (f) => (
    <>
      <Cards key={f} list={["7♠ 9♦", "K♣ 6♥", "A♠ 8♦", "A♠ 8♦ 7♣"][f]} />
      <Tag>
        {["7 + 9 = 16", "10 + 6 = 16", "11 + 8 = 19", "1 + 8 + 7 = 16"][f]}
      </Tag>
    </>
  ),
};
const vn: Step[] = [
  {
    title: "Hơn điểm nhà cái là thắng",
    text: "Một người cầm cái, những người còn lại so bài với cái. Gần 21 điểm hơn cái thì ăn, nhưng không được quá 21. Cái đổi sau mỗi ván.",
    frames: 2,
    pace: 2000,
    scene: (f) => (
      <>
        <Row label={f ? "Nhà cái · 17" : "Nhà cái"}>
          <Cards key={f} list={f ? "10♠ 7♦" : "? ?"} />
        </Row>
        <Row label="Bạn · 20">
          <Cards list="K♥ J♣" tone={f ? "good" : ""} />
        </Row>
      </>
    ),
  },
  values,
  {
    title: "Đặt xu trước khi chia",
    text: "Có 30 giây để chọn số xu, theo số chẵn và không quá mức cái trả được. Không đặt thì nghỉ ván đó.",
    frames: 4,
    pace: 1000,
    scene: (f) => (
      <>
        <span className="bjToken">{[2, 4, 8, 8][f]}</span>
        <div className="gLine">
          <Press on={f === 1}>+2</Press>
          <Press on={f === 2}>+4</Press>
          <Press on={f === 3}>Đặt {[2, 4, 8, 8][f]}</Press>
        </div>
      </>
    ),
  },
  {
    title: "Rút hay dừng?",
    text: "Dưới 16 điểm bắt buộc rút thêm. Từ 16 trở lên được dừng. Mỗi lượt có 20 giây, hết giờ máy rút hoặc dừng giúp bạn.",
    frames: 3,
    pace: 1600,
    scene: (f) => (
      <>
        <Cards list={f ? "5♠ 8♦ 6♥" : "5♠ 8♦"} tone={f === 2 ? "good" : ""} />
        <Tag tone={f ? "good" : "bad"}>
          {f ? "19 điểm, dừng được" : "13 điểm, phải rút"}
        </Tag>
        <div className="gLine">
          <Press on={f === 1}>Rút</Press>
          <Press on={f === 2}>Dừng</Press>
        </div>
      </>
    ),
  },
  {
    title: "Ba tay bài đặc biệt",
    text: "Mạnh nhất là xì bàn, rồi xì dách, rồi ngũ linh. Cả ba đều thắng mọi tay tính điểm thường. Hai ngũ linh thì ít điểm hơn thắng.",
    frames: 3,
    pace: 1900,
    scene: (f) => (
      <Row
        label={
          [
            "Xì bàn · hai lá Át",
            "Xì dách · Át và lá 10 điểm",
            "Ngũ linh · 5 lá không quá 21",
          ][f]
        }
      >
        <Cards
          key={f}
          tone="good"
          list={["A♠ A♥", "A♦ K♣", "2♠ 3♦ 4♣ 5♥ 6♠"][f]}
        />
      </Row>
    ),
  },
  {
    title: "Cái xét bài",
    text: "Cái đủ 16 điểm có thể xét từng người rồi rút tiếp, hoặc xét hết một lượt. Người đã xét thì giữ nguyên kết quả.",
    frames: 3,
    pace: 1500,
    scene: (f) => (
      <>
        <Row label="Nhà cái · 18">
          <Cards list="10♦ 8♠" />
        </Row>
        <Seats
          list={[
            ["🐼", "Hà", f > 0 ? "17, thua" : "Chờ xét", f > 0 ? "bad" : ""],
            [
              "🐯",
              "Minh",
              f > 1 ? "20, thắng" : "Chờ xét",
              f > 1 ? "good" : "",
            ],
          ]}
        />
      </>
    ),
  },
  {
    title: "Ăn thua một ăn một",
    text: "Thắng thì nhận đúng số xu đã đặt từ cái, thua thì mất số đó, bằng điểm thì hoàn lại. Bạn quắc là thua, kể cả khi cái cũng quắc.",
    frames: 3,
    pace: 1600,
    scene: (f) => (
      <>
        <span className="bjToken">8</span>
        <Tag tone={(["good", "bad", ""] as const)[f]}>
          {["Thắng · +8 xu", "Thua · −8 xu", "Hòa · hoàn 8 xu"][f]}
        </Tag>
      </>
    ),
  },
];
const international: Step[] = [
  {
    title: "Hơn điểm máy là thắng",
    text: "Bạn đấu riêng với máy, không phụ thuộc người khác. Gần 21 điểm hơn máy thì ăn, quá 21 là thua ngay. Chơi một mình cũng được.",
    frames: 2,
    pace: 2000,
    scene: (f) => (
      <>
        <Row label={f ? "Máy · 18" : "Máy · một lá úp"}>
          <Cards key={f} list={f ? "10♠ 8♦" : "10♠ ?"} />
        </Row>
        <Row label="Bạn · 20">
          <Cards list="K♥ J♣" tone={f ? "good" : ""} />
        </Row>
      </>
    ),
  },
  values,
  {
    title: "Rút hoặc dừng",
    text: "Rút để thêm một lá, Dừng để chốt điểm. Mỗi lượt có 20 giây, hết giờ tự dừng. Máy luôn rút tới khi đủ 17 điểm.",
    frames: 3,
    pace: 1600,
    scene: (f) => (
      <>
        <Cards list={f ? "9♠ 4♦ 7♥" : "9♠ 4♦"} tone={f === 2 ? "good" : ""} />
        <Tag>{f ? "20 điểm" : "13 điểm"}</Tag>
        <div className="gLine">
          <Press on={f === 1}>Rút</Press>
          <Press on={f === 2}>Dừng</Press>
        </div>
      </>
    ),
  },
  {
    title: "Gấp đôi",
    text: "Hai lá đầu đẹp thì gấp đôi: số xu đặt nhân hai, nhận đúng một lá nữa rồi dừng. Hay dùng khi đang có 10 hoặc 11 điểm.",
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <div className="gLine">
        <span className="bjToken">{f ? 8 : 4}</span>
        <Row label={f ? "Bạn · 21" : "Bạn · 11"}>
          <Cards list={f ? "6♠ 5♦ K♣" : "6♠ 5♦"} tone={f ? "good" : ""} />
        </Row>
      </div>
    ),
  },
  {
    title: "Tách đôi",
    text: "Hai lá đầu cùng hạng thì tách thành hai tay, mỗi tay một phần cược riêng. Chỉ tách một lần. Tách hai Át thì mỗi tay nhận thêm đúng một lá.",
    frames: 2,
    pace: 2000,
    scene: (f) =>
      f ? (
        <div className="gLine">
          <Row label="Tay 1 · 4 xu">
            <Cards list="8♠ K♦" />
          </Row>
          <Row label="Tay 2 · 4 xu">
            <Cards list="8♥ 10♣" />
          </Row>
        </div>
      ) : (
        <Row label="Một tay · 4 xu">
          <Cards list="8♠ 8♥" />
        </Row>
      ),
  },
  {
    title: "Blackjack ăn 3:2",
    text: "Át và lá 10 điểm ngay từ đầu là blackjack, đặt 4 xu được 6. Thắng thường ăn một ăn một, bằng điểm thì hoàn xu. Mỗi trận tối đa 5 ván.",
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <>
        <Cards list="A♠ K♥" tone="good" />
        <Tag tone={f ? "good" : ""}>{f ? "Nhận 6 xu" : "Đặt 4 xu"}</Tag>
      </>
    ),
  },
];

const hands: [string, string][] = [
  ["Thùng phá sảnh · 5 lá liên tiếp cùng chất", "6♥ 7♥ 8♥ 9♥ 10♥"],
  ["Tứ quý · 4 lá giống nhau", "9♠ 9♣ 9♦ 9♥ 4♠"],
  ["Cù lũ · 3 lá giống nhau và một đôi", "K♠ K♦ K♥ 5♣ 5♦"],
  ["Thùng · 5 lá cùng chất", "2♦ 6♦ 9♦ J♦ A♦"],
  ["Sảnh · 5 lá liên tiếp", "5♠ 6♦ 7♣ 8♥ 9♠"],
  ["Sám cô · 3 lá giống nhau", "7♠ 7♦ 7♥ K♣ 3♠"],
  ["Hai đôi", "J♠ J♥ 4♦ 4♣ A♠"],
  ["Một đôi", "A♠ A♦ 9♣ 6♥ 3♠"],
  ["Mậu thầu · so lá cao nhất", "K♠ J♦ 8♣ 6♥ 3♠"],
];
const poker: Step[] = [
  {
    title: "Ghép 5 lá mạnh nhất",
    text: "Bạn có 2 lá riêng, cả bàn dùng chung 5 lá. Ai ghép được 5 lá mạnh nhất từ 7 lá đó thì ăn pot, tức là toàn bộ xu đã cược.",
    frames: 2,
    pace: 2100,
    scene: (f) => (
      <>
        <Row label="Bài chung">
          <Cards list="9♠ 4♦ 9♥ K♣ 2♠" />
        </Row>
        <Row label={f ? <Tag tone="good">Cù lũ 9 và K</Tag> : "Bài của bạn"}>
          <Cards list="9♦ K♥" tone={f ? "good" : ""} />
        </Row>
      </>
    ),
  },
  {
    title: "Nút D và tiền đặt trước",
    text: `Nút D chuyển sang người kế sau mỗi ván. Hai người ngồi sau nút D phải đặt trước 1 và 2 xu. Mức này lên 2/4 từ ván 6 và 3/6 từ ván 11.`,
    frames: 3,
    pace: 1500,
    scene: (f) => {
      const notes = ["Nút D", "Đặt 1", "Đặt 2"];
      return (
        <Seats
          list={(
            [
              ["🦊", "Huy"],
              ["🐼", "Hà"],
              ["🐯", "Minh"],
            ] as const
          ).map(([a, b], i) => {
            const k = (i - f + 3) % 3;
            return [a, b, notes[k], k ? "" : "good"];
          })}
        />
      );
    },
  },
  {
    title: "Bốn vòng cược",
    text: "Cược khi mới có 2 lá, sau 3 lá chung đầu tiên, sau lá thứ 4 và sau lá thứ 5. Còn từ hai người sau vòng cuối thì ngửa bài so.",
    frames: 4,
    pace: 1500,
    scene: (f) => (
      <>
        <Row label={"Vòng " + (f + 1)}>
          <Cards
            list={
              ["? ? ? ? ?", "9♠ 4♦ 9♥ ? ?", "9♠ 4♦ 9♥ K♣ ?", "9♠ 4♦ 9♥ K♣ 2♠"][
                f
              ]
            }
          />
        </Row>
        <Tag>
          {["Mới có 2 lá riêng", "Mở 3 lá", "Mở lá thứ 4", "Mở lá cuối"][f]}
        </Tag>
      </>
    ),
  },
  {
    title: "Đến lượt bạn",
    text: "Mỗi lượt có 25 giây. Mức tố ít nhất phải bằng lần tố trước. Hết giờ thì tự Xem, hoặc bỏ bài nếu đang phải trả thêm.",
    frames: 4,
    pace: 1900,
    scene: (f) => (
      <>
        <div className="gLine">
          {["Bỏ bài", "Xem", "Theo 4", "Tố 12"].map((v, i) => (
            <Press key={v} on={i === f}>
              {v}
            </Press>
          ))}
        </div>
        <Tag>
          {
            [
              "Thôi ván này, mất phần đã cược",
              "Không cược thêm, khi chưa ai cược",
              "Trả cho bằng mức hiện tại",
              "Nâng mức, người khác phải theo",
            ][f]
          }
        </Tag>
      </>
    ),
  },
  {
    title: "Bài từ mạnh đến yếu",
    text: "Cùng loại thì so lá cao hơn, bằng hẳn thì chia đều pot. Khác Tiến lên: Át lớn nhất, 2 nhỏ nhất và chất bài không phân cao thấp.",
    frames: 9,
    pace: 1500,
    scene: (f) => (
      <Row
        label={
          <>
            {f + 1}. {hands[f][0]}
          </>
        }
      >
        <Cards key={f} list={hands[f][1]} />
      </Row>
    ),
  },
  {
    title: "Tất tay và pot phụ",
    text: "Hết xu vẫn được tất tay. Bạn chỉ ăn của mỗi người tối đa bằng số mình bỏ ra, phần dư thành pot phụ cho những người còn lại tranh.",
    frames: 2,
    pace: 2300,
    scene: (f) => (
      <>
        <Seats
          list={[
            ["🦊", "Huy", "Tất tay 10", ""],
            ["🐼", "Hà", "Cược 30", ""],
            ["🐯", "Minh", "Cược 30", ""],
          ]}
        />
        <div className="gLine">
          <Tag tone={f ? "" : "good"}>Pot chính 30 · cả ba</Tag>
          <Tag tone={f ? "good" : ""}>Pot phụ 40 · Hà, Minh</Tag>
        </div>
      </>
    ),
  },
  {
    title: "Xu trong trận",
    text: `Cần ít nhất 2 xu để vào ván và mang tối đa ${maxStack} xu. Trận có tối đa ${pokerLength} ván, ván sau tự chia. Rời giữa ván thì mất phần đã cược.`,
    frames: 2,
    pace: 2000,
    scene: (f) => (
      <>
        <Tag>{f ? "Ván 2 · tự chia" : "Ván 1 · kết quả"}</Tag>
        <Seats
          list={[
            ["🦊", "Huy", f ? "62 xu" : "+12 xu", "good"],
            ["🐼", "Hà", f ? "44 xu" : "−6 xu", f ? "" : "bad"],
            ["🐯", "Minh", f ? "44 xu" : "−6 xu", f ? "" : "bad"],
          ]}
        />
      </>
    ),
  },
];

const Pair = ({ dice, rolling }: { dice: number[]; rolling?: boolean }) => (
  <div className="gPair">
    {dice.map((n, i) => (
      <Die key={i} n={n} rolling={rolling} />
    ))}
  </div>
);
const race = { a: 0, b: 1 };
// The corner of the board around the red gate and home.
const near = "-2 50 92 46";
const horse: Step[] = [
  {
    title: "Đưa cả đội ngựa về chuồng",
    text: "Mỗi người một màu, xuất phát từ góc của mình, đi một vòng quanh bàn theo chiều kim đồng hồ rồi lên chuồng. Ai đưa đủ ngựa về trước thì thắng.",
    frames: 6,
    pace: 900,
    scene: (f) => (
      <HorseBoard
        color={{ a: 0, b: 1, c: 2, d: 3 }}
        pieces={{
          a: [[0, 13, 27, 41, 55, 61][f], -1],
          b: [-1, -1],
          c: [-1, -1],
          d: [-1, -1],
        }}
      />
    ),
  },
  {
    title: "Ra đôi hoặc 1-6 để ra quân",
    text: "Mỗi lượt tung hai xúc xắc. Ngựa chỉ ra khỏi chuồng khi được đôi (hai viên giống nhau) hoặc cặp 1 và 6. Được đôi hay 1-6 còn được tung thêm.",
    frames: 4,
    pace: 1400,
    scene: (f) => (
      <div className="gLine wide">
        <div className="gCol">
          <Pair
            dice={
              [
                [3, 5],
                [4, 4],
                [1, 6],
                [2, 3],
              ][f]
            }
            rolling
            key={f}
          />
          <Tag tone={f ? "good" : "bad"}>
            {["Chưa ra được", "Ra quân", "Tung thêm", "Đi 5 ô"][f]}
          </Tag>
        </div>
        <HorseBoard
          view="-2 -2 154 92"
          color={race}
          pieces={{ a: [[-1, 0, 7, 12][f], -1], b: [-1, -1] }}
        />
      </div>
    ),
  },
  {
    title: "Một ngựa đi tổng hai viên",
    text: "Ra 2 và 3 thì một ngựa đi 5 ô. Riêng khi ra đôi, bạn được chọn đi cả tổng hoặc chỉ một viên: ra 3-3 thì đi 6 hoặc đi 3.",
    frames: 4,
    pace: 1500,
    scene: (f) => (
      <div className="gLine wide">
        <div className="gCol">
          <Pair dice={f < 2 ? [2, 3] : [3, 3]} />
          <Tag>{["Ra 2-3", "Đi 5", "Đôi: đi 6", "Hoặc đi 3"][f]}</Tag>
        </div>
        <HorseBoard
          view={near}
          color={race}
          pieces={{ a: [[0, 5, 6, 3][f]], b: [] }}
        />
      </div>
    ),
  },
  {
    title: "Đá ngựa đối thủ",
    text: "Dừng đúng ô có ngựa của người khác thì đá con đó về lại chuồng xuất phát, nó phải chờ đôi hoặc 1-6 để ra lại từ đầu.",
    frames: 5,
    pace: 1000,
    scene: (f) => (
      <div className="gLine wide">
        <Pair dice={[1, 2]} />
        <HorseBoard
          view="-2 -2 154 92"
          color={race}
          pieces={{ a: [[1, 2, 4, 4, 4][f]], b: [f < 2 ? 46 : -1] }}
        />
      </div>
    ),
  },
  {
    title: "Không được nhảy qua",
    text: "Có ngựa chắn giữa đường, kể cả ngựa của bạn, thì không đi qua được. Muốn đi phải tung ra số nhỏ hơn, hoặc đúng số để đá.",
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <div className="gLine wide">
        <div className="gCol">
          <Pair dice={f ? [1, 1] : [2, 5]} />
          <Tag tone={f ? "good" : "bad"}>{f ? "Đi được" : "Bị chắn"}</Tag>
        </div>
        <HorseBoard
          view={near}
          color={race}
          pieces={{ a: [f ? 3 : 1], b: [46] }}
        />
      </div>
    ),
  },
  {
    title: "Dừng đúng cửa rồi lên chuồng",
    text: "Đi hết vòng phải dừng đúng cửa chuồng. Từ cửa, ra mấy điểm thì lên ô đó, như 1-3 lên ô 4. Trong chuồng, mỗi lần ra đôi được leo thêm 1 ô.",
    frames: 5,
    pace: 1500,
    scene: (f) => (
      <div className="gLine wide">
        <div className="gCol">
          <Pair
            dice={
              [
                [2, 3],
                [2, 3],
                [1, 3],
                [5, 5],
                [2, 2],
              ][f]
            }
          />
          <Tag tone={f > 1 ? "good" : undefined}>
            {["Cần 5", "Tới cửa", "Lên ô 4", "Lên ô 5", "Lên ô 6"][f]}
          </Tag>
        </div>
        <HorseBoard
          view={near}
          color={race}
          pieces={{ a: [[50, 55, 59, 60, 61][f]], b: [] }}
        />
      </div>
    ),
  },
  {
    title: "Tính xu",
    text: `Đủ ngựa ở các ô cao nhất (2 ngựa là ô 6 và 5) thì thắng ngay. Còn lại xếp theo quãng đường đã đi. Nhì, ba, tư trả ${stake}, ${stake * 2}, ${stake * 3} xu cho người nhất. Có máy chơi cùng thì không tính xu.`,
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <Seats
        list={[
          ["🦊", "Nhất", f ? "+12 xu" : "2/2 ngựa", f ? "good" : ""],
          ["🐼", "Nhì", f ? "−2 xu" : "1/2 ngựa", f ? "bad" : ""],
          ["🐯", "Ba", f ? "−4 xu" : "1/2 ngựa", f ? "bad" : ""],
          ["🐸", "Tư", f ? "−6 xu" : "0/2 ngựa", f ? "bad" : ""],
        ]}
      />
    ),
  },
];
const memory: Step[] = [
  {
    title: "Tìm các cặp giống nhau",
    text: "16 thẻ úp là 8 cặp hình Tết. Mỗi lượt lật hai thẻ, giống nhau thì giữ lại, khác nhau thì úp xuống. Nhớ vị trí để tìm nhanh hơn.",
    frames: 5,
    pace: 1100,
    scene: (f) => (
      <div className="gMemory">
        {[0, 1, 2, 1, 0, 2].map((n, i) => {
          const up = [[], [0], [0, 1], [0], [0, 4]][f].includes(i);
          return (
            <span key={i} className={up ? "up" : ""}>
              {up ? <Picture symbol={n} /> : "Tết"}
            </span>
          );
        })}
      </div>
    ),
  },
  {
    title: "Xong càng nhanh càng nhiều xu",
    text: `Giờ tính từ lúc lật thẻ đầu tiên. Xong trong ${goals[0]} giây được 3 xu, ${goals[1]} giây được 2, ${goals[2]} giây được 1. Mỗi ngày nhận tối đa ${dailyCap} xu.`,
    frames: 3,
    pace: 1400,
    scene: (f) => (
      <Seats
        list={goals.map((g, i) => [
          "⏱",
          g + " giây",
          "+" + (3 - i) + " xu",
          f === i ? "good" : "",
        ])}
      />
    ),
  },
];
const trip = (
  at: number[],
  own: Record<number, [number, number] | undefined> = {},
  out = -1,
) => ({
  seats: at.map((v, i) => ({
    id: String(i),
    piece: [0, 3, 4][i],
    at: v,
    out: i === out,
  })),
  own: Object.fromEntries(
    Object.entries(own).map(([c, v]) => [
      c,
      { id: String(v![0]), level: v![1] },
    ]),
  ),
});
const tycoon: Step[] = [
  {
    title: "Du lịch ba miền, gom thật nhiều đất",
    text: "Mỗi người có 1,5 tỉ. Lần lượt tung hai xúc xắc và đi theo chiều kim đồng hồ. Hết giờ, ai có nhiều tiền và tài sản nhất thì thắng. Phá sản thì bị loại.",
    frames: 4,
    pace: 1700,
    scene: (f) => (
      <FlatBoard
        look={trip([[0, 5, 11, 18][f], [0, 0, 7, 7][f]], {
          ...(f > 0 && { 5: [0, 0] }),
          ...(f > 1 && { 7: [1, 0], 11: [0, 0] }),
          ...(f > 2 && { 18: [0, 0] }),
        })}
      />
    ),
  },
  {
    title: "Dừng ở đất trống thì được mua",
    text: "Mua xong, ô đất có viền màu của bạn. Không muốn mua thì bỏ qua, người đến sau vẫn mua được. Nhà ga cũng mua được.",
    frames: 3,
    pace: 1600,
    scene: (f) => (
      <div className="gLine wide">
        <FlatBoard
          crop={[6, 2.2]}
          look={trip([f ? 6 : 4], f > 1 ? { 6: [0, 0] } : {})}
        />
        <Tag tone={f > 1 ? "good" : undefined}>
          {["Đi 2 ô", "Giá 110tr", "Đã mua"][f]}
        </Tag>
      </div>
    ),
  },
  {
    title: "Quay lại đất mình để xây nhà",
    text: "Mỗi lần dừng ở đất của mình được xây một hay nhiều nhà, tối đa 4. Có đủ 4 nhà, lần ghé sau được xây khách sạn.",
    frames: 4,
    pace: 1500,
    scene: (f) => (
      <div className="gLine wide">
        <FlatBoard
          crop={[25, 2.2]}
          look={trip([f ? 25 : 22], { 25: [0, [0, 2, 4, 5][f]] })}
        />
        <Tag tone={f ? "good" : undefined}>
          {["Đất của bạn", "2 nhà", "4 nhà", "Khách sạn"][f]}
        </Tag>
      </div>
    ),
  },
  {
    title: "Ghé đất người khác thì trả tiền thuê",
    text: "Càng nhiều nhà, tiền thuê càng cao. Có đủ 3 ô cùng vùng thì tiền thuê gấp đôi. Ga thì càng nhiều ga, vé càng đắt.",
    frames: 3,
    pace: 1700,
    scene: (f) => (
      <div className="gLine wide">
        <FlatBoard
          crop={[17, 2.2]}
          look={trip([0, f ? 18 : 15], {
            17: [0, 0],
            18: [0, 2],
            ...(f > 1 && { 21: [0, 0] }),
          })}
        />
        <Tag tone={f ? "bad" : undefined}>
          {["Đất có 2 nhà", "Trả 285tr", "Đủ vùng: 570tr"][f]}
        </Tag>
      </div>
    ),
  },
  {
    title: "Tung ra đôi và ô Kẹt xe",
    text: "Ra đôi thì được tung thêm, nhưng ba lần đôi liên tiếp là bị kẹt xe. Muốn thoát: tung ra đôi, trả 50tr, hoặc dùng thẻ. Sau ba lần tung thì phải trả 50tr.",
    frames: 4,
    pace: 1400,
    scene: (f) => (
      <div className="gLine wide">
        <div className="gCol">
          <Pair
            key={f}
            dice={
              [
                [3, 3],
                [5, 5],
                [2, 2],
                [4, 4],
              ][f]
            }
            rolling
          />
          <Tag tone={f === 2 ? "bad" : "good"}>
            {["Tung thêm", "Tung thêm", "Kẹt xe", "Ra đôi, thoát"][f]}
          </Tag>
        </div>
        <FlatBoard crop={[8, 2]} look={trip([[2, 12, 8, 16][f]])} />
      </div>
    ),
  },
  {
    title: "Lì xì, xin xăm và lương",
    text: "Lì xì thường là được tiền. Xin xăm thì hên xui. Tiền điện và Sắm Tết phải trả. Mỗi lần qua ô Xuất phát lĩnh 200tr.",
    frames: 4,
    pace: 1600,
    scene: (f) => (
      <div className="gLine wide">
        <FlatBoard
          crop={[[3, 26, 10, 0][f], 2.2]}
          look={trip([[3, 26, 10, 0][f]])}
        />
        <Tag tone={f === 0 || f === 3 ? "good" : "bad"}>
          {["Được 100tr", "Trả 50tr", "Trả 100tr", "Lĩnh 200tr"][f]}
        </Tag>
      </div>
    ),
  },
  {
    title: "Trao đổi đất và khi hết tiền",
    text: "Trước khi tung, bạn có thể đề nghị đổi đất kèm tiền với người khác. Thiếu tiền trả nợ thì bán nhà, bán đất cho ngân hàng bằng nửa giá. Bán hết vẫn thiếu là phá sản.",
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <div className="gLine wide">
        <FlatBoard
          crop={[14, 1.8]}
          look={trip([12, 16], {
            11: [0, 0],
            14: [f ? 0 : 1, 0],
            15: [0, 0],
            12: [f ? 1 : 0, 0],
          })}
        />
        <Tag tone={f ? "good" : undefined}>
          {f ? "Đủ vùng Duyên hải" : "Đổi ga lấy đất"}
        </Tag>
      </div>
    ),
  },
  {
    title: "Tính xu",
    text: `Tiền trong bàn chỉ dùng trong ván. Cuối ván, người thứ nhì trả ${tycoonStake} xu cho người nhất, mỗi hạng sau trả thêm ${tycoonStake} xu. Có máy chơi cùng thì không tính xu.`,
    frames: 2,
    pace: 1900,
    scene: (f) => (
      <Seats
        list={[
          ["🦊", "Nhất", f ? "+12 xu" : "4,2 tỉ", f ? "good" : ""],
          ["🐼", "Nhì", f ? "−2 xu" : "3,1 tỉ", f ? "bad" : ""],
          ["🐯", "Ba", f ? "−4 xu" : "1,9 tỉ", f ? "bad" : ""],
          ["🐸", "Tư", f ? "−6 xu" : "Phá sản", f ? "bad" : ""],
        ]}
      />
    ),
  },
];
const guides = {
  cards,
  loto,
  vn,
  international,
  poker,
  horse,
  tycoon,
  memory,
};
export type GuideId = keyof typeof guides;

export function Guide({ id }: { id: GuideId }) {
  const steps = guides[id];
  const [at, go] = useState(0);
  const [f, frame] = useState(0);
  const [still, stop] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const touch = useRef<number>(undefined);
  const step = steps[Math.min(at, steps.length - 1)];
  const turn = (n: number) => {
    const to = Math.max(0, Math.min(steps.length - 1, n));
    go(to);
    // A paused guide shows the final picture of each step.
    frame(still ? steps[to].frames - 1 : 0);
  };
  useEffect(() => turn(0), [id]);
  useEffect(() => {
    if (still) return;
    const t = setInterval(
      () => frame((v) => (v + 1) % step.frames),
      step.pace ?? 1500,
    );
    return () => clearInterval(t);
  }, [step, still]);
  return (
    <div
      className="guide"
      role="group"
      aria-roledescription="hướng dẫn"
      aria-label={"Bước " + (at + 1) + " trên " + steps.length}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") turn(at + 1);
        if (e.key === "ArrowLeft") turn(at - 1);
      }}
      onPointerDown={(e) => (touch.current = e.clientX)}
      onPointerUp={(e) => {
        const d = e.clientX - (touch.current ?? e.clientX);
        if (Math.abs(d) > 45) turn(at + (d < 0 ? 1 : -1));
      }}
    >
      <div className="gScene">
        <div className="gStage" aria-hidden key={id + at}>
          {step.scene(Math.min(f, step.frames - 1))}
        </div>
      </div>
      <div className="gText" aria-live="polite">
        <h3>
          {at + 1}. {step.title}
        </h3>
        <p>{step.text}</p>
        <button
          className="gPause"
          aria-label={still ? "Chạy hình minh họa" : "Dừng hình minh họa"}
          onClick={() => stop(!still)}
        >
          {still ? <Play size={16} /> : <Pause size={16} />}
        </button>
      </div>
      <div className="gNav">
        <button
          aria-label="Bước trước"
          disabled={!at}
          onClick={() => turn(at - 1)}
        >
          <ChevronLeft />
        </button>
        <div>
          {steps.map((v, i) => (
            <button
              key={v.title}
              aria-label={"Bước " + (i + 1) + ": " + v.title}
              aria-current={i === at ? "step" : undefined}
              onClick={() => turn(i)}
            />
          ))}
        </div>
        <button
          aria-label="Bước tiếp"
          disabled={at === steps.length - 1}
          onClick={() => turn(at + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
function Tabs<T extends string>({
  list,
  value,
  onPick,
  label,
}: {
  list: [T, string][];
  value: T;
  onPick: (v: T) => void;
  label: string;
}) {
  return (
    <div className="tabs gTabs" aria-label={label}>
      {list.map(([k, name]) => (
        <button
          key={k}
          className={k === value ? "selected" : ""}
          aria-pressed={k === value}
          onClick={() => onPick(k)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
const modes: [GuideId, string][] = [
  ["vn", "Xì Dách"],
  ["international", "Blackjack quốc tế"],
];
// Every guide, with a picker. In a room it opens on the game being played.
export function GuideBook({ start = "cards" }: { start?: GuideId }) {
  const [id, pick] = useState<GuideId>(start);
  return (
    <div className="gBook">
      <h2>Cách chơi</h2>
      <Tabs
        label="Chọn trò chơi"
        value={id}
        onPick={pick}
        list={[
          ["cards", "Tiến lên"],
          ["loto", "Lô tô"],
          ["vn", "Xì Dách"],
          ["international", "Blackjack"],
          ["poker", "Poker"],
          ["horse", "Cá ngựa"],
          ["tycoon", "Tỉ phú"],
          ["memory", "Lật hình"],
        ]}
      />
      <Guide id={id} />
    </div>
  );
}
export type Info = {
  title: string;
  people: string;
  about: string;
  time?: string;
  coins?: string;
  game?: string;
};
export function Preview({
  info,
  art,
  onCreate,
}: {
  info: Info;
  art: CSSProperties;
  onCreate: (mode: string) => void;
}) {
  const [mode, pick] = useState<GuideId>("vn");
  const id = info.game === "blackjack" ? mode : (info.game as GuideId);
  return (
    <div className={"gPreview" + (info.game ? "" : " soon")}>
      <div className="gAbout">
        <div className="art" style={art} />
        <div>
          <h2>{info.title}</h2>
          <p>{info.about}</p>
        </div>
        <ul>
          <li>
            <UsersRound size={17} /> {info.people} người
          </li>
          {info.time && (
            <li>
              <Clock3 size={17} /> {info.time}
            </li>
          )}
          {info.coins && (
            <li>
              <Coins size={17} /> {info.coins}
            </li>
          )}
        </ul>
        {info.game ? (
          <button className="primary" onClick={() => onCreate(mode)}>
            Tạo phòng <ArrowRight />
          </button>
        ) : (
          <strong>Sắp ra mắt</strong>
        )}
      </div>
      {info.game && (
        <div className="gHow">
          {info.game === "blackjack" && (
            <Tabs label="Chọn luật" list={modes} value={mode} onPick={pick} />
          )}
          <Guide id={id} />
        </div>
      )}
    </div>
  );
}
