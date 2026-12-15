# -*- coding: utf-8 -*-
"""영문·중국어 안내 페이지 생성기 (외국인을 위한 공매 안내 4쪽씩).
실행: python3 scripts/intl_pages.py  → static/en/*.html, static/zh/*.html 를 새로 씁니다.
내용을 고칠 때는 이 파일을 고치고 다시 실행하세요. (법·제도 내용은 2026년 11월 기준)"""
import os, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://gongmae24.com'
PAGES = ['index', 'how-to-bid', 'rules', 'glossary']
FONT = '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.onload=null;this.media=\'all\'"><noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>'

def url(lang, page):
    return f'{SITE}/{lang}/' + ('' if page == 'index' else page)

# ---------------------------------------------------------------- 영어
EN = {
 'lang': 'en', 'htmllang': 'en', 'brand': 'Gongmae24',
 'nav': {'index': 'Start here', 'how-to-bid': 'How to bid', 'rules': 'Rules for foreigners', 'glossary': 'Korean terms'},
 'back': 'Gongmae24 home (Korean)',
 'foot': ('This guide is general information as of November 2026, not legal or tax advice. Rules can change; always check the official Onbid notice '
          'and the district office (구청) before you bid. Data on Gongmae24 comes from Korea Asset Management Corporation (KAMCO) Onbid via the public data portal. '
          'Gongmae24 does not bid on your behalf or act as a broker.'),
 'src': ('Data sources: Public Data Portal (data.go.kr) · KAMCO Onbid OpenAPI · Ministry of Land, Infrastructure and Transport real transaction price data'
         '<br>Item photos: original Onbid (onbid.co.kr) auction notices by KAMCO'),
 'pages': {}
}
EN['pages']['index'] = {
 'title': 'Korean Public Auctions (Onbid) for Foreigners – Seized Property, Cars & Gold | Gongmae24',
 'desc': 'Can foreigners buy at Korean public auctions? Yes, with an alien registration number. How Onbid works, how to read listings in won (만·억), and links to today’s auctions of apartments, land, cars, gold and watches.',
 'h1': 'Korean public auctions for foreigners',
 'lede': 'Government agencies in Korea sell seized and surplus property online through <b>Onbid</b>, run by the Korea Asset Management Corporation (KAMCO). Apartments, land, cars, gold bars and watches are sold every week, often below appraised value. Gongmae24 collects these listings every hour.',
 'body': '''
<article class="article" id="can">
<h2>Can foreigners take part?</h2>
<p><b>Yes, if you live in Korea.</b> Onbid accepts individual members including foreigners. To sign up and bid you will need:</p>
<ul>
<li>An <b>Alien Registration Number</b> (on your ARC) or a domestic residence report number for overseas Koreans</li>
<li>A <b>mobile phone in your own name</b> for identity verification</li>
<li>A simple-authentication app or a joint certificate (공동인증서) to sign your bid</li>
<li>A Korean bank account to pay the deposit and get it back</li>
</ul>
<p>If you live abroad without these, bidding directly is very difficult. Some land (for example near military bases) and housing in the Seoul area have extra rules for foreigners. See <a href="/en/rules">Rules for foreigners</a>.</p>
</article>

<article class="article" id="read">
<h2>How to read a listing on Gongmae24</h2>
<p>Our listings are in Korean. These are the parts you need:</p>
<div class="xread">
<div><span class="ko">최저 1억 2,000만원</span><span>Minimum bid: <b>120,000,000 won</b></span></div>
<div><span class="ko">감정가의 50%</span><span>The minimum bid is <b>50% of the appraised value</b></span></div>
<div><span class="ko">유찰 3회</span><span>Nobody bid in <b>3 earlier rounds</b>, so the price was lowered each time</span></div>
<div><span class="ko">마감 D-2 · 내일 마감</span><span>Bidding <b>closes in 2 days</b> · closes tomorrow</span></div>
<div><span class="ko">입찰 예정 12.7</span><span>Bidding <b>has not started yet</b> (opens Dec 7)</span></div>
<div><span class="ko">반값</span><span>“Half price”: 50% of appraisal or less</span></div>
</div>
<p class="tip"><b>Reading Korean money:</b> 만 = 10,000 won, 억 = 100,000,000 won. So 75만원 = 750,000 won and 3억 5,000만원 = 350,000,000 won.</p>
</article>

<article class="article" id="browse">
<h2>Browse today’s auctions</h2>
<div class="guide-links">
<a href="/c/goods-car">Used cars<span>중고차 공매</span></a>
<a href="/c/goods-gold">Gold & jewelry<span>금·귀금속 공매</span></a>
<a href="/c/goods-under-1m">Items under 1,000,000 won<span>100만원 이하</span></a>
<a href="/c/all-apt">Apartments (nationwide)<span>전국 아파트</span></a>
<a href="/c/re-half">Property at half the appraisal<span>반값 부동산</span></a>
<a href="/c/">All categories & regions<span>지역·종류별 모아보기</span></a>
</div>
<p class="muted small">Tip: tap the globe button at the top right of any page and choose English to see it machine-translated by Google.</p>
</article>
'''
}
EN['pages']['how-to-bid'] = {
 'title': 'How to Bid on Onbid as a Foreigner: Sign-up, Deposit, Payment | Gongmae24',
 'desc': 'Step-by-step: register on Onbid with your alien registration number, verify your identity, pay the 10% bid deposit, submit an electronic bid, pay the balance and complete registration and the foreigner acquisition report.',
 'h1': 'How to bid on Onbid, step by step',
 'lede': 'Everything happens online at onbid.co.kr. There is no auction room to visit. The site is in Korean, so keep this page open while you go.',
 'body': '''
<article class="article">
<ol class="steps5">
<li><b>Sign up as a foreign member</b><span>On onbid.co.kr choose individual membership for foreigners. Enter your alien registration number (or the real-name number a Korean institution gave you), the address on your ARC, and verify with a phone in your own name.</span></li>
<li><b>Set up identity verification for bidding</b><span>Before your first bid, complete real-name verification (실명인증) in your member info and register simple authentication (간편인증) or a joint certificate (공동인증서). Individuals can submit bids with simple authentication.</span></li>
<li><b>Read the official notice</b><span>On Gongmae24, open an item and tap “온비드 원문 보기” (view original). The notice shows the minimum bid, bidding period, deposit rate, balance deadline, delivery terms and warnings (유의사항). Use a translation app on this page. <b>This is the most important step.</b></span></li>
<li><b>Pay the deposit and bid</b><span>When you apply, Onbid issues a virtual account for that item. Before the deadline, send the bid deposit (usually 10% of your bid; check the notice) from an account in your own name, enter your bid amount and sign it.</span></li>
<li><b>Results</b><span>After bidding closes, the highest valid bid wins. Results appear in “나의 온비드” (My Onbid). If you lose, the deposit is returned to your account.</span></li>
<li><b>Pay the balance and take over</b><span>Pay the rest of the price by the deadline in the notice. If you do not, you can lose the deposit. Property is then registered in your name; cars need transfer registration; goods are picked up where they are stored.</span></li>
<li><b>Report the acquisition (real estate)</b><span>Foreigners who acquire real estate in Korea must report it to the city/county/district office (시·군·구청): within 60 days for a contract, or within 6 months for acquisitions that are not contracts, such as court auctions (counted from full payment). Ask the office which applies to your sale.</span></li>
</ol>
<p class="tip"><b>Money from abroad:</b> If you are a non-resident and bring funds from overseas to buy real estate, a foreign-exchange report at your bank (외국환은행) is usually required before using the money. Ask your bank first.</p>
</article>
<article class="article">
<h2>Costs to plan for</h2>
<ul>
<li><b>Real estate:</b> acquisition tax and registration fees, repairs, and possibly costs to move out current occupants (명도). Taxes are generally the same as for Koreans.</li>
<li><b>Cars:</b> about 7% of the price for transfer registration and acquisition tax, plus towing and repairs.</li>
<li><b>Goods:</b> transport and dismantling costs are usually the buyer’s.</li>
</ul>
<p>Each item page on Gongmae24 has a calculator for the maximum bid and a money plan. Use the globe button for English.</p>
</article>
'''
}
EN['pages']['rules'] = {
 'title': 'What Foreigners Can’t Easily Buy in Korea: Land Permits, Seoul Housing Rules | Gongmae24',
 'desc': 'Foreigner land transaction permit zones (all of Seoul, 23 Gyeonggi cities, Incheon districts) until Aug 25, 2027, military protection zones, the 60-day acquisition report and the court-auction exception, explained simply.',
 'h1': 'Rules for foreign buyers',
 'lede': 'Foreigners can generally buy Korean real estate on the same terms as Koreans, after reporting it. A few areas and housing types need a permit first. Check these before you bid.',
 'body': '''
<article class="article">
<h2>1. Report every acquisition</h2>
<p>Under the Real Estate Transaction Reporting Act, a foreigner must report real estate acquired in Korea to the local office: <b>within 60 days</b> of a contract, or <b>within 6 months</b> for non-contract acquisitions such as court auctions or inheritance. Late or false reports can be fined (up to 3 million won for contracts, 1 million won for non-contract acquisitions).</p>
</article>
<article class="article">
<h2>2. Land that needs a permit before you buy</h2>
<p>For land in <b>military base and military facility protection zones</b>, designated cultural heritage protection areas, ecological and landscape conservation areas and special wildlife protection areas, a foreigner needs a permit from the local office <b>before the contract</b>. Without it the contract has no effect. In August 2026 the government also added <b>353 outer islands</b> (including Ulleungdo and Udo in Jeju) where foreigners need a permit to buy land.</p>
<p class="tip">Check an address on <b>토지이음 (eum.go.kr)</b>: enter the lot number and look for 군사시설보호구역 (military protection zone) in the land use plan.</p>
</article>
<article class="article">
<h2>3. Housing in the Seoul area: foreigner permit zone</h2>
<p>All of <b>Seoul</b>, <b>23 cities and counties in Gyeonggi</b> and most districts of <b>Incheon</b> are “foreigner land transaction permit zones” for housing. The designation was extended on Aug 26, 2026 and now runs <b>until Aug 25, 2027</b>.</p>
<ul>
<li>Covers apartments, detached and multi-family houses, row houses and multiplex housing. <b>Officetels are not covered.</b></li>
<li>To buy, you need a permit from the local government, must <b>move in within 4 months</b> and <b>live there for 2 years</b>. Renting it out right away is not allowed.</li>
<li>You must submit a funding plan and the source of overseas funds.</li>
<li><b>Court auctions (경매) are exempt</b> from this permit. For Onbid public sales it depends on the type of sale: tax-delinquency sales and ordinary sale contracts can be treated differently. <b>Ask the district office before you bid</b>, and read the notice carefully.</li>
</ul>
</article>
<article class="article">
<h2>4. Items beginners should skip</h2>
<ul>
<li><b>Shares, bonds and rights</b> (주식·채권·권리): hard to sell and value.</li>
<li><b>Partial ownership</b> (공유지분, 지분): you buy only a share and need the other owners’ agreement to use it.</li>
<li>Notices mentioning <b>대항력 있는 임차인</b> (a tenant whose deposit you may have to repay), <b>유치권</b> (lien) or <b>법정지상권</b> (statutory surface right).</li>
<li>Prices below 30% of the appraisal usually hide a condition. Gongmae24 marks these as warnings.</li>
</ul>
</article>
<p class="muted small pad-x">Official information: Ministry of Land, Infrastructure and Transport (molit.go.kr), Real Estate Transaction Management System (rtms.molit.go.kr), Invest Korea (investkorea.org).</p>
'''
}
EN['pages']['glossary'] = {
 'title': 'Korean Auction Terms in English: 감정가, 최저입찰가, 유찰, 낙찰 | Gongmae24',
 'desc': 'A Korean–English glossary of public auction words you will see on Onbid and Gongmae24: appraised value, minimum bid, failed round, deposit, winning bid, seized property, lien and more.',
 'h1': 'Korean auction terms',
 'lede': 'The words you will see on Onbid notices and Gongmae24 listings, with what they mean in practice.',
 'terms': [
  ('공매', 'gongmae', 'Public sale by a government agency on Onbid (online). Different from 경매, a court auction.'),
  ('경매', 'gyeongmae', 'Court auction run by a district court.'),
  ('온비드', 'Onbid', 'The national online disposal system run by KAMCO, where public sales take place.'),
  ('감정가', 'appraised value', 'Value set by a licensed appraiser. It can differ from the market price.'),
  ('최저입찰가 / 최저가', 'minimum bid', 'The lowest amount you can bid in this round. Lower bids are invalid.'),
  ('유찰', 'failed round', 'Nobody bid, so the item goes to the next round at a lower price.'),
  ('입찰보증금', 'bid deposit', 'Usually 10% of your bid, paid to a virtual account before the deadline. Returned if you lose.'),
  ('개찰', 'opening of bids', 'When bidding closes and results are opened.'),
  ('낙찰 / 낙찰가', 'winning bid', 'The bid that won and its amount.'),
  ('잔금', 'balance', 'The rest of the price, due by the deadline in the notice. Missing it can cost you the deposit.'),
  ('압류재산', 'seized property', 'Property seized for unpaid taxes and sold by KAMCO. The most common type.'),
  ('국유재산 / 공유재산', 'state / local government property', 'Property owned by the state or a local government.'),
  ('수의계약', 'private contract', 'You can sign a contract at a set price without bidding.'),
  ('명도', 'eviction / handover', 'Getting current occupants to move out so you can take over the property.'),
  ('공유지분 / 지분', 'partial share', 'Only part of the property is sold.'),
  ('대항력 있는 임차인', 'tenant with priority', 'A tenant whose deposit the new owner may have to repay.'),
  ('유치권', 'lien', 'Someone (often a contractor) may hold the property until paid.'),
  ('법정지상권', 'statutory surface right', 'The building owner may have a right to keep using the land.'),
  ('토지거래허가', 'land transaction permit', 'Permit needed before buying in certain zones.'),
  ('감정평가서', 'appraisal report', 'Detailed report with photos and the basis of the appraised value.'),
  ('유의사항', 'notes / warnings', 'The warnings section of the notice. Read it first.'),
  ('이전등록', 'transfer registration', 'Registering a car in your name after purchase.'),
 ]
}

# ---------------------------------------------------------------- 중국어 (简体)
ZH = {
 'lang': 'zh', 'htmllang': 'zh-Hans', 'brand': '公卖24',
 'nav': {'index': '入门', 'how-to-bid': '投标步骤', 'rules': '外国人规定', 'glossary': '韩语术语'},
 'back': '公卖24 首页（韩语）',
 'foot': ('本指南为截至2026年11月的一般信息，不构成法律或税务建议。制度可能变化，投标前请务必确认 Onbid 原文公告并咨询所在区厅（구청）。'
          '公卖24 的数据来自韩国资产管理公社（KAMCO）Onbid 的公共数据。公卖24 不代为投标，也不从事中介。'),
 'src': ('数据来源：公共数据门户（data.go.kr）· 韩国资产管理公社（KAMCO）Onbid OpenAPI · 国土交通部实际交易价格公开资料'
         '<br>物品照片来源：韩国资产管理公社 Onbid（onbid.co.kr）公告原文'),
 'pages': {}
}
ZH['pages']['index'] = {
 'title': '外国人如何参加韩国公拍（Onbid）：房产、汽车、黄金 | 公卖24',
 'desc': '外国人可以参加韩国公拍吗？持有外国人登录号码即可。介绍 Onbid 的运作方式、如何看懂韩元金额（万·亿），以及今日公拍的公寓、土地、二手车、黄金和名表。',
 'h1': '外国人也能参加的韩国公拍',
 'lede': '韩国政府机关通过韩国资产管理公社（KAMCO）运营的 <b>Onbid</b> 在网上出售查封财产和闲置资产。公寓、土地、汽车、金条、手表每周都在拍卖，常常低于评估价。公卖24 每小时汇总这些物品。',
 'body': '''
<article class="article" id="can">
<h2>外国人可以参加吗？</h2>
<p><b>在韩国居住的外国人可以参加。</b>Onbid 接受包括外国人在内的个人会员。注册和投标需要：</p>
<ul>
<li><b>外国人登录号码</b>（外国人登录证上的号码），或海外同胞的国内居所申报号码</li>
<li><b>本人名义的手机</b>，用于身份验证</li>
<li>用于电子签名的简易认证或共同认证书（공동인증서）</li>
<li>用于缴纳和退还保证金的韩国银行账户</li>
</ul>
<p>如果您住在海外、没有以上条件，直接投标会非常困难。另外，军事设施附近的土地和首都圈住宅对外国人有额外规定，请看<a href="/zh/rules">外国人规定</a>。</p>
</article>

<article class="article" id="read">
<h2>如何看懂公卖24 的物品信息</h2>
<p>物品信息是韩语，下面是需要看懂的部分：</p>
<div class="xread">
<div><span class="ko">최저 1억 2,000만원</span><span>最低出价：<b>1亿2千万韩元</b>（120,000,000 韩元）</span></div>
<div><span class="ko">감정가의 50%</span><span>最低出价为<b>评估价的 50%</b></span></div>
<div><span class="ko">유찰 3회</span><span>前面<b>3轮无人出价（流拍）</b>，价格每次下调</span></div>
<div><span class="ko">마감 D-2 · 내일 마감</span><span><b>2天后截止</b> · 明天截止</span></div>
<div><span class="ko">입찰 예정 12.7</span><span><b>尚未开始投标</b>（12月7日开始）</span></div>
<div><span class="ko">반값</span><span>“半价”：评估价的 50% 以下</span></div>
</div>
<p class="tip"><b>韩元单位：</b>만 = 1万韩元，억 = 1亿韩元。例如 75만원 = 75万韩元，3억 5,000만원 = 3亿5千万韩元。</p>
</article>

<article class="article" id="browse">
<h2>看看今天的公拍</h2>
<div class="guide-links">
<a href="/c/goods-car">二手车<span>중고차 공매</span></a>
<a href="/c/goods-gold">黄金·首饰<span>금·귀금속 공매</span></a>
<a href="/c/goods-under-1m">100万韩元以下的物品<span>100만원 이하</span></a>
<a href="/c/all-apt">公寓（全国）<span>전국 아파트</span></a>
<a href="/c/re-half">评估价半价以下的房产<span>반값 부동산</span></a>
<a href="/c/">按地区·类别浏览<span>지역·종류별 모아보기</span></a>
</div>
<p class="muted small">提示：点击任意页面右上角的地球按钮，选择“简体中文”，即可用谷歌自动翻译浏览。</p>
</article>
'''
}
ZH['pages']['how-to-bid'] = {
 'title': '外国人如何在 Onbid 投标：注册、保证金、付款流程 | 公卖24',
 'desc': '分步说明：用外国人登录号码注册 Onbid、完成实名认证、缴纳10%投标保证金、提交电子投标、支付余款，并办理登记和外国人取得申报。',
 'h1': 'Onbid 投标步骤',
 'lede': '全部流程都在 onbid.co.kr 网上完成，不需要去拍卖现场。网站是韩语，建议一边看本页一边操作。',
 'body': '''
<article class="article">
<ol class="steps5">
<li><b>注册外国人会员</b><span>在 onbid.co.kr 选择外国人个人会员，输入外国人登录号码（或韩国机构发给您的实名号码）、外国人登录证上的地址，并用本人名义的手机完成验证。</span></li>
<li><b>设置投标用的身份认证</b><span>第一次投标前，在会员信息中完成实名认证（실명인증），并登记简易认证（간편인증）或共同认证书（공동인증서）。个人会员可以用简易认证提交投标。</span></li>
<li><b>阅读原文公告</b><span>在公卖24 打开物品，点击“온비드 원문 보기”（查看原文）。公告里有最低出价、投标期间、保证金比例、余款期限、交付条件和注意事项（유의사항）。可以用翻译软件阅读。<b>这是最重要的一步。</b></span></li>
<li><b>缴纳保证金并投标</b><span>申请投标后，Onbid 会为该物品发放专用虚拟账户。截止前从本人名义账户汇入保证金（通常为出价的10%，以公告为准），输入出价并签名提交。</span></li>
<li><b>查看结果</b><span>投标截止后，最高的有效出价中标。结果在“나의 온비드”（我的 Onbid）查看。未中标的保证金会退回您的账户。</span></li>
<li><b>支付余款并接收</b><span>在公告规定的期限内支付余款，逾期可能失去保证金。房产办理所有权登记；汽车办理过户登记；动产到保管地点自行领取。</span></li>
<li><b>办理取得申报（房产）</b><span>外国人在韩国取得房地产，须向所在市·郡·区厅申报：合同取得在60天内；法院拍卖等非合同取得在6个月内（从付清价款之日起算）。请向区厅确认您的情况适用哪一种。</span></li>
</ol>
<p class="tip"><b>从海外汇入资金：</b>非居民用海外资金购买韩国房地产，通常需要先在外汇银行（외국환은행）办理外汇交易申报。请先咨询您的银行。</p>
</article>
<article class="article">
<h2>需要预算的费用</h2>
<ul>
<li><b>房产：</b>取得税和登记费、维修费，以及可能需要的让原住户搬离的费用（명도）。税负原则上与韩国人相同。</li>
<li><b>汽车：</b>过户登记和取得税约为价格的7%，另加拖运和维修费。</li>
<li><b>动产：</b>运输和拆卸费用通常由买方承担。</li>
</ul>
<p>公卖24 每个物品页面都有最高出价计算器和资金计划，可用右上角地球按钮切换为中文。</p>
</article>
'''
}
ZH['pages']['rules'] = {
 'title': '外国人在韩国买房买地的限制：土地交易许可、首都圈住宅规定 | 公卖24',
 'desc': '外国人土地交易许可区（首尔全境、京畿23个市郡、仁川各区）延长至2027年8月25日、军事设施保护区、60天取得申报以及法院拍卖的例外，简单说明。',
 'h1': '外国买家需要知道的规定',
 'lede': '外国人原则上可以和韩国人一样购买韩国房地产，只需事后申报。但部分地区和住宅类型需要事先许可，请在投标前确认。',
 'body': '''
<article class="article">
<h2>1. 每次取得都要申报</h2>
<p>根据《不动产交易申报等相关法律》，外国人在韩国取得房地产须向所在地政府申报：合同取得<b>60天内</b>，法院拍卖、继承等非合同取得<b>6个月内</b>。逾期或虚假申报会被罚款（合同取得最高300万韩元，非合同取得最高100万韩元）。</p>
</article>
<article class="article">
<h2>2. 需要事先许可的土地</h2>
<p>位于<b>军事基地和军事设施保护区</b>、指定文化遗产保护区、生态·景观保护区、野生生物特别保护区的土地，外国人须在<b>签订合同前</b>取得当地政府许可，否则合同无效。2026年8月，政府还把<b>353个外围岛屿</b>（包括郁陵岛、济州牛岛等）新指定为外国人购买土地需许可的地区。</p>
<p class="tip">可在<b>土地利用信息网 토지이음（eum.go.kr）</b>输入地号，查看土地利用计划中是否有“군사시설보호구역”（军事设施保护区）。</p>
</article>
<article class="article">
<h2>3. 首都圈住宅：外国人土地交易许可区</h2>
<p><b>首尔全境</b>、<b>京畿道23个市郡</b>和<b>仁川</b>大部分区被指定为外国人住宅土地交易许可区。2026年8月26日起延长一年，<b>至2027年8月25日</b>。</p>
<ul>
<li>适用于公寓、独栋和多户住宅、联排和多世代住宅。<b>Officetel（商住两用）不在范围内。</b></li>
<li>购买需取得当地政府许可，<b>4个月内入住</b>并<b>实际居住2年</b>，不能马上出租。</li>
<li>须提交资金筹措计划和海外资金来源。</li>
<li><b>法院拍卖（경매）不需要此许可。</b>Onbid 公拍则视出售类型而定：欠税查封财产公拍和普通出售合同的处理可能不同。<b>投标前请向区厅确认</b>，并仔细阅读公告。</li>
</ul>
</article>
<article class="article">
<h2>4. 新手最好避开的物品</h2>
<ul>
<li><b>股票、债券、权利</b>（주식·채권·권리）：难以估值，也难以变现。</li>
<li><b>共有份额</b>（공유지분、지분）：只买到一部分，使用需其他共有人同意。</li>
<li>公告中出现 <b>대항력 있는 임차인</b>（新业主可能要退还押金的租户）、<b>유치권</b>（留置权）、<b>법정지상권</b>（法定地上权）的物品。</li>
<li>价格低于评估价30%的物品通常有隐藏条件，公卖24 会标为风险。</li>
</ul>
</article>
<p class="muted small pad-x">官方信息：韩国国土交通部（molit.go.kr）、不动产交易管理系统（rtms.molit.go.kr）、Invest Korea（investkorea.org）。</p>
'''
}
ZH['pages']['glossary'] = {
 'title': '韩国公拍韩语术语中文对照：감정가、최저입찰가、유찰、낙찰 | 公卖24',
 'desc': 'Onbid 和公卖24 上常见的公拍韩语词汇中文对照：评估价、最低出价、流拍、保证金、中标、查封财产、留置权等。',
 'h1': '公拍韩语术语对照',
 'lede': 'Onbid 公告和公卖24 物品信息中常见的词，以及它们在实际中的意思。',
 'terms': [
  ('공매', 'gongmae / 公拍', '政府机关在 Onbid 网上公开出售。不同于法院拍卖（경매）。'),
  ('경매', 'gyeongmae / 法院拍卖', '由地方法院主持的拍卖。'),
  ('온비드', 'Onbid', '韩国资产管理公社运营的国家电子资产处置系统，公拍在这里进行。'),
  ('감정가', '评估价', '由持证评估师评定的价格，可能与市价不同。'),
  ('최저입찰가 / 최저가', '最低出价', '本轮可出的最低金额，低于此价无效。'),
  ('유찰', '流拍', '无人出价，下一轮降价再拍。'),
  ('입찰보증금', '投标保证金', '通常为出价的10%，截止前汇入虚拟账户，未中标退还。'),
  ('개찰', '开标', '投标截止后公开结果。'),
  ('낙찰 / 낙찰가', '中标 / 中标价', '中标的出价及其金额。'),
  ('잔금', '余款', '公告规定期限内须付清的剩余价款，逾期可能失去保证金。'),
  ('압류재산', '查封财产', '因欠税被查封、由韩国资产管理公社出售的财产，数量最多。'),
  ('국유재산 / 공유재산', '国有财产 / 地方公有财产', '国家或地方政府拥有的财产。'),
  ('수의계약', '协议购买', '不经投标，按既定价格直接签约。'),
  ('명도', '腾房 / 交付', '让原住户搬离，接收房屋。'),
  ('공유지분 / 지분', '共有份额', '只出售房产的一部分。'),
  ('대항력 있는 임차인', '有对抗力的租户', '新业主可能需要退还其押金的租户。'),
  ('유치권', '留置权', '有人（多为施工方）可能在收到款项前占有该房产。'),
  ('법정지상권', '法定地上权', '建筑物所有人可能有权继续使用土地。'),
  ('토지거래허가', '土地交易许可', '在特定区域购买前必须取得的许可。'),
  ('감정평가서', '评估报告', '含照片和评估依据的详细报告。'),
  ('유의사항', '注意事项', '公告中的注意事项部分，请先阅读。'),
  ('이전등록', '过户登记', '购车后把车辆登记到自己名下。'),
 ]
}

def glossary_body(t):
    rows = ''.join(f'<div><dt><span class="ko" lang="ko">{html.escape(k)}</span> · {html.escape(e)}</dt><dd>{html.escape(d)}</dd></div>' for k, e, d in t['terms'])
    return f'<article class="article"><dl class="words xwords">{rows}</dl></article>'

def page(L, key):
    P = L['pages'][key]
    other = ZH if L is EN else EN
    body = P.get('body') or glossary_body(P)
    ap = lambda k: f'/{L["lang"]}/' + ('' if k == 'index' else k)
    nav = ''.join(f'<a href="{ap(k)}"{" aria-current=\"page\"" if k == key else ""}>{html.escape(v)}</a>' for k, v in L['nav'].items())
    alts = ''.join(f'<link rel="alternate" hreflang="{X["htmllang"]}" href="{url(X["lang"], key)}">\n' for X in (EN, ZH))
    alts += f'<link rel="alternate" hreflang="ko" href="{SITE}/guide">\n<link rel="alternate" hreflang="x-default" href="{SITE}/guide">\n' if key == 'index' else ''
    import json
    ld = json.dumps({'@context': 'https://schema.org', '@type': 'Article', 'headline': P['h1'], 'inLanguage': L['htmllang'],
                     'publisher': {'@type': 'Organization', 'name': L['brand'], 'url': SITE}}, ensure_ascii=False).replace('<', '\\u003c')
    return f'''<!doctype html>
<html lang="{L['htmllang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(P['title'])}</title>
<meta name="description" content="{html.escape(P['desc'])}">
<link rel="canonical" href="{url(L['lang'], key)}">
{alts}<meta property="og:title" content="{html.escape(P['title'])}">
<meta property="og:description" content="{html.escape(P['desc'])}">
<meta property="og:image" content="{SITE}/og.png">
<meta name="theme-color" content="#F3EFE7">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
{FONT}
<link rel="stylesheet" href="/style.css">
<script type="application/ld+json">{ld}</script>
</head>
<body>
<div class="app intl">
<div class="topbar">
<a class="icon-btn" href="/" aria-label="{html.escape(L['back'])}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>
<span class="topbar-title">{html.escape(L['brand'])}</span>
<span style="width:44px"></span>
</div>
<header class="guide-hero">
<p class="kicker">{html.escape(L['brand'])} · {"Guide for foreigners" if L is EN else "外国人指南"}</p>
<h1>{html.escape(P['h1'])}</h1>
<p>{P['lede']}</p>
<nav class="toc" aria-label="Guide">{nav}</nav>
</header>
{body}
<nav class="xnext pad-x" aria-label="More">{"".join(f'<a href="{ap(k)}">{html.escape(v)} →</a>' for k, v in L['nav'].items() if k != key)}</nav>
<p class="disclaimer">{html.escape(L['foot'])}<br><a href="/">{html.escape(L['back'])}</a> · <a href="/{other['lang']}/{'' if key == 'index' else key}">{"中文" if L is EN else "English"}</a> · <a href="/about">About · Contact</a></p>
<p class="src-note">{html.escape(L['src']).replace('&lt;br&gt;', '<br>')}</p>
</div>
</body>
</html>
'''

for L in (EN, ZH):
    d = os.path.join(ROOT, 'static', L['lang'])
    os.makedirs(d, exist_ok=True)
    for key in PAGES:
        with open(os.path.join(d, f'{key}.html'), 'w', encoding='utf-8') as f:
            f.write(page(L, key))
print('ok', [f'{L["lang"]}/{k}.html' for L in (EN, ZH) for k in PAGES])
