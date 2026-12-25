import test from "node:test";
import assert from "node:assert/strict";
import { sellerData } from "../src/lib/seller.ts";

const example = {
  offer:"report", consent:true, name:"Тест", phone:"+7 (900) 000-00-00",
  messenger:"Telegram", handle:"@example", town:"Кингисепп",street:"Примерная",
  house:"1",rooms:"2",area:"54,3",floor:"4",floors:"9",repair:"Можно жить",
  time:"До трёх месяцев",buy:"Дом"
};
test("Отчёт с параметрами и контактом",()=>{
  const data=sellerData({...example,source:"other",dealStage:"won"});
  assert.equal(data.source,"seller-report");
  assert.equal(data.dealStage,"new-lead");
  assert.equal(data.reportStatus,"pending");
  for(const field of ["54,3","Кингисепп","Telegram","@example","Дом"])assert.ok(data.message.includes(field));
});
test("Разбор и консультация",()=>{
  const data=sellerData({...example,offer:"review",link:"https://example.com/1"});
  assert.equal(data.source,"seller-review");
  assert.ok(data.message.includes("https://example.com/1"));
  assert.equal(data.reportStatus,undefined);
  assert.equal(sellerData({...example,offer:"talk",messenger:"MAX"}).source,"seller-talk");
});
test("Невалидные заявки",()=>{
  for(const invalid of [{consent:false},{name:" "},{phone:"123"},{town:""},{area:"0"},{floor:"10"},{kitchen:"55"},{offer:"review"},{offer:"review",link:"javascript:void(0)"},{messenger:"other"},{offer:"other"}]){
    assert.equal(sellerData({...example,...invalid}),undefined);
  }
});
