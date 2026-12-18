// Canlı event takibinin (getContractEvents = eth_getLogs) tek istekte
// tarayabileceği en fazla blok sayısı.
//
// Alchemy PAYG'de 2027-02-01'den itibaren tek eth_getLogs isteği en fazla
// 10.000 blok tarayabilir; daha genişi için $149/ay'lık 1M blok ek paketi
// gerekiyor. Takip 15 sn'de bir koşuyor ve her turda ~75 (Base, ~0,2 sn/blok)
// ile ~150 (Robinhood, ~0,1 sn/blok) blok tarıyor. Bundan çok büyük bir
// boşluk ancak uykudan uyanan sekme ya da zincir karışıklığı demek
// (Robinhood'da 10.000 blok ≈ 17 dk, Base'de ≈ 33 dk).
//
// O durumda geçmişi getLogs ile kovalamıyoruz: başlangıcı en son bloğa
// alıyoruz. Kaçan durum zaten sayfaların 2 dk'lık tam okumasıyla tazeleniyor;
// event takibi sadece o okumayı beklemeden anlık UI güncellemesi için.
export const MAX_LOG_BLOCK_RANGE = BigInt(5_000);
