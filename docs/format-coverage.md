# What both answer formats can do

This table comes from [one list of capabilities](../scripts/format-capabilities.mjs). A [test](../test/format-coverage.test.mjs) runs each line in both formats and compares the draft, the views and the lists. It also fails if an action of the present format or an argument of a tool is missing here.

| Area | Functions | A, actions | B, tools |
| --- | ---: | --- | --- |
| Views | 31 | `open` `search` `form` `screen` | `open_view` |
| Interface | 7 | `theme` `language` `menu` `timer` `undo` `play` | `change_interface` |
| Lists | 11 | `list` `afford` | `show_list` |
| Entries | 18 | `Task` `Event` `Study` `Shopping` `Expense` `Goal` `Habit` `Alarm` `Medication` `Bill` `remind` `edit` `sessions` | `create_entry` |
| Changes | 11 | `move` `edit` `done` `reopen` `order` `remove` | `change_entry` `remove_entry` |
| Days | 4 | `shift` `replan` `removeDay` | `change_day` `remove_day` |
| Money | 10 | `budget` `reserve` `costs` `estimate` `deposit` `withdraw` `editBill` | `change_money` `save_for_goal` `change_bill` |
| Memory | 3 | `remember` `replace` `forget` | `change_note` |
| Workspace | 11 | `group` `rename` `moveGroup` `removeGroup` `groupType` `area` `section` | `organise` |
| Projects | 3 | `project` `deadline` | `organise` |
| Settings | 4 | `setting` | `organise` |
| Draft | 4 | `move` `keep` `Event` `cancel` | `change_entry` `note_wishes` `create_entry` |
| Saved data | 8 | `read` | `read_data` |
| Message, wishes, conversation, question, refusal | 5 | first element, `wants`, `talk`, `ask`, `no` | `note_wishes` |

## Views

| Function | A | B |
| --- | --- | --- |
| Open Today | `["open","Today"]` | `open_view {"view":"Today"}` |
| Open Calendar | `["open","Calendar"]` | `open_view {"view":"Calendar"}` |
| Open Tasks | `["open","Tasks"]` | `open_view {"view":"Tasks"}` |
| Open Study | `["open","Study"]` | `open_view {"view":"Study"}` |
| Open Shopping | `["open","Shopping"]` | `open_view {"view":"Shopping"}` |
| Open Goals | `["open","Goals"]` | `open_view {"view":"Goals"}` |
| Open Finance | `["open","Finance"]` | `open_view {"view":"Finance"}` |
| Open Routines | `["open","Routines"]` | `open_view {"view":"Routines"}` |
| Open Insights | `["open","Insights"]` | `open_view {"view":"Insights"}` |
| Open Health | `["open","Health"]` | `open_view {"view":"Health"}` |
| Open Work | `["open","Work"]` | `open_view {"view":"Work"}` |
| Open Settings | `["open","Settings"]` | `open_view {"view":"Settings"}` |
| Open Reminders | `["open","Reminders"]` | `open_view {"view":"Reminders"}` |
| Open Search | `["open","Search"]` | `open_view {"view":"Search"}` |
| Open Memory | `["open","Memory"]` | `open_view {"view":"Memory"}` |
| Open Privacy | `["open","Privacy"]` | `open_view {"view":"Privacy"}` |
| Open Workspace | `["open","Workspace"]` | `open_view {"view":"Workspace"}` |
| Open Focus | `["open","Focus"]` | `open_view {"view":"Focus"}` |
| Open Budget | `["open","Budget"]` | `open_view {"view":"Budget"}` |
| Open Account | `["open","Account"]` | `open_view {"view":"Account"}` |
| Open Install | `["open","Install"]` | `open_view {"view":"Install"}` |
| Open CheckIn | `["open","CheckIn"]` | `open_view {"view":"CheckIn"}` |
| Open the chat, close a module | `["open","Chat"]` | `open_view {"view":"Chat"}` |
| Calendar on a day, week or month with a group | `["open","Calendar","2031-02-05","Week","Kapela"]` | `open_view {"view":"Calendar","date":"2031-02-05","scale":"Week","group":"Kapela"}` |
| Calendar with a group on its own | `["open","Calendar",null,"Day","Kapela"]` | `open_view {"view":"Calendar","group":"Kapela"}` |
| Open, done or all tasks | `["open","Tasks","Done"]` | `open_view {"view":"Tasks","tasks":"Done"}` |
| Finance of another month | `["open","Finance","2031-01-10"]` | `open_view {"view":"Finance","date":"2031-01-10"}` |
| Own group | `["open","Kapela"]` | `open_view {"view":"Kapela"}` |
| Search | `["search","umowa"]` | `open_view {"search":"umowa"}` |
| Empty form of each kind | `["form","Bill"]` | `open_view {"form":"Bill"}` |
| Buttons and fields of an open form | `["screen"]` | `open_view {"screen":true}` |

## Interface

| Function | A | B |
| --- | --- | --- |
| Theme | `["theme","light"]` | `change_interface {"theme":"light"}` |
| Language, fifteen of them | `["language","zh-CN"]` | `change_interface {"language":"zh-CN"}` |
| Side menu | `["menu","close"]` | `change_interface {"menu":"close"}` |
| Focus timer | `["timer","start",25]` | `change_interface {"timer":"start","minutes":25}` |
| Timer pause and reset | `["timer","pause"]` | `change_interface {"timer":"pause"}` |
| Undo the last change | `["undo"]` | `change_interface {"undo":true}` |
| Gifts and walks | `["play","flower"]` | `change_interface {"play":"flower"}` |

## Lists

| Function | A | B |
| --- | --- | --- |
| List: day | `["list","day"]` | `show_list {"list":"day"}` |
| List: week | `["list","week"]` | `show_list {"list":"week"}` |
| List: bills | `["list","bills"]` | `show_list {"list":"bills"}` |
| List: expenses | `["list","expenses"]` | `show_list {"list":"expenses"}` |
| List: spending | `["list","spending"]` | `show_list {"list":"spending"}` |
| List: goals | `["list","goals"]` | `show_list {"list":"goals"}` |
| List: shopping | `["list","shopping"]` | `show_list {"list":"shopping"}` |
| List: reminders | `["list","reminders"]` | `show_list {"list":"reminders"}` |
| List: memory | `["list","memory"]` | `show_list {"list":"memory"}` |
| One named row of a day | `["list","expenses","2031-02-03","Kawa"]` | `show_list {"list":"expenses","date":"2031-02-03","name":"Kawa"}` |
| Money left after a purchase | `["afford",60]` | `show_list {"purchase_gbp":60}` |

## Entries

| Function | A | B |
| --- | --- | --- |
| Add: Task | `["Task","Umowa","2031-02-05","10:00",45,"Work",null,"Once","High"]` | `create_entry {"kind":"Task","title":"Umowa","date":"2031-02-05","time":"10:00","minutes":45,"group":"Work","repeat":"Once","priority":"High"}` |
| Add: Event | `["Event","Koncert","2031-02-05","19:00",120]` | `create_entry {"kind":"Event","title":"Koncert","date":"2031-02-05","time":"19:00","minutes":120}` |
| Add: Study | `["Study","Fizyka","2031-02-05","08:00",60]` | `create_entry {"kind":"Study","title":"Fizyka","date":"2031-02-05","time":"08:00","minutes":60}` |
| Add: Shopping | `["Shopping","Mleko","2031-02-03",null,null,null,1.2]` | `create_entry {"kind":"Shopping","title":"Mleko","date":"2031-02-03","amount_gbp":1.2}` |
| Add: Expense | `["Expense","Bilet","2031-02-03",null,null,null,7.5]` | `create_entry {"kind":"Expense","title":"Bilet","date":"2031-02-03","amount_gbp":7.5}` |
| Add: Savings goal | `["Goal","Laptop","2031-08-01",null,null,null,1200]` | `create_entry {"kind":"Goal","title":"Laptop","date":"2031-08-01","amount_gbp":1200}` |
| Add: Goal without money | `["Goal","Maraton","2031-08-01"]` | `create_entry {"kind":"Goal","title":"Maraton","date":"2031-08-01"}` |
| Add: Habit | `["Habit","Spacer","2031-02-03","18:00",30,null,null,"Weekdays"]` | `create_entry {"kind":"Habit","title":"Spacer","date":"2031-02-03","time":"18:00","minutes":30,"repeat":"Weekdays"}` |
| Add: Alarm | `["Alarm","Pobudka","2031-02-05","06:30"]` | `create_entry {"kind":"Alarm","title":"Pobudka","date":"2031-02-05","time":"06:30"}` |
| Add: Private reminder | `["Medication",null,"2031-02-05","08:00"]` | `create_entry {"kind":"Medication","date":"2031-02-05","time":"08:00"}` |
| Add: Bill | `["Bill","Internet","2031-02-05",null,null,null,30,"Monthly"]` | `create_entry {"kind":"Bill","title":"Internet","date":"2031-02-05","amount_gbp":30,"repeat":"Monthly"}` |
| Reminder that rings | `["remind","Paczka","2031-02-05","17:00"]` | `create_entry {"kind":"Reminder","title":"Paczka","date":"2031-02-05","time":"17:00"}` |
| Reminder on a saved entry | `["remind","Dentysta"]` | `create_entry {"kind":"Reminder","title":"Dentysta"}` |
| Repeating reminder | `["Task","Woda","2031-02-03","11:00",null,null,null,"Daily",null,true]` | `create_entry {"kind":"Reminder","title":"Woda","date":"2031-02-03","time":"11:00","repeat":"Daily"}` |
| Alert on a new entry | `["Event","Lot","2031-02-05","06:00",90,null,null,null,null,true]` | `create_entry {"kind":"Event","title":"Lot","date":"2031-02-05","time":"06:00","minutes":90,"alert":true}` |
| One entry after another | `["Task","Mycie","2031-02-05","09:00",40]` `["Task","Suszenie","2031-02-05","after",20]` | `create_entry {"kind":"Task","title":"Mycie","date":"2031-02-05","time":"09:00","minutes":40}` `create_entry {"kind":"Task","title":"Suszenie","date":"2031-02-05","after_previous":true,"minutes":20}` |
| Last day and notes of a new entry | `["Event","Kurs","2031-02-05","18:00",60,null,null,"Weekly"]` `["edit","Kurs",{"until":"2031-04-02","notes":"Sala 3"}]` | `create_entry {"kind":"Event","title":"Kurs","date":"2031-02-05","time":"18:00","minutes":60,"repeat":"Weekly","until":"2031-04-02","notes":"Sala 3"}` |
| Sessions before a deadline | `["sessions","Algebra",180,60,"2031-02-14",{"from":"2031-02-05","start":"16:00","end":"20:00","kind":"Study","perDay":1,"days":[1,2,3,4,5]}]` | `create_entry {"kind":"Study","title":"Algebra","sessions":{"total_minutes":180,"session_minutes":60,"last_day":"2031-02-14","from":"2031-02-05","start":"16:00","end":"20:00","per_day":1,"weekdays":[1,2,3,4,5]}}` |

## Changes

| Function | A | B |
| --- | --- | --- |
| New day and hour | `["move","Raport","2031-02-05","11:00"]` | `change_entry {"title":"Raport","date":"2031-02-05","time":"11:00"}` |
| Remove the hour | `["move","Raport",null,""]` | `change_entry {"title":"Raport","time":""}` |
| All other fields | `["edit","Raport",{"title":"Raport końcowy","minutes":50,"group":"Work","priority":"High","alert":true,"notes":"Druk"}]` | `change_entry {"title":"Raport","new_title":"Raport końcowy","minutes":50,"group":"Work","priority":"High","alert":true,"notes":"Druk"}` |
| Amount of an expense | `["edit","last:Expense",{"GBP":4.5}]` | `change_entry {"title":"last:Expense","amount_gbp":4.5}` |
| Repeat and last day of a series | `["edit","Joga",{"repeat":"Weekdays","until":"2031-05-01"}]` | `change_entry {"title":"Joga","repeat":"Weekdays","until":"2031-05-01"}` |
| Done, on a day of a series | `["done","Joga","2031-02-03"]` | `change_entry {"title":"Joga","saved_date":"2031-02-03","done":true}` |
| Pay a bill | `["done","Czynsz","2031-02-03"]` | `change_entry {"title":"Czynsz","saved_date":"2031-02-03","done":true}` |
| Open again | `["reopen","Gotowe"]` | `change_entry {"title":"Gotowe","done":false}` |
| Task that waits for another | `["order","Pranie","Raport"]` | `change_entry {"title":"Pranie","after":"Raport"}` |
| Remove a dependency | `["order","Pranie"]` | `change_entry {"title":"Pranie","after":""}` |
| Remove one entry | `["remove","Pranie","2031-02-04"]` | `remove_entry {"title":"Pranie","saved_date":"2031-02-04"}` |

## Days

| Function | A | B |
| --- | --- | --- |
| Move a day with exceptions | `["shift","2031-02-04",60,{"except":["Dentysta"]}]` | `change_day {"date":"2031-02-04","minutes":60,"except":["Dentysta"]}` |
| Some kinds to another day from an hour | `["shift","2031-02-04",0,{"to":"2031-02-05","only":["Task"],"start":"10:00"}]` | `change_day {"date":"2031-02-04","to":"2031-02-05","only":["Task"],"start":"10:00"}` |
| Spread a blocked day | `["replan","2031-02-04",3]` | `change_day {"date":"2031-02-04","spread_days":3}` |
| Remove a whole day | `["removeDay","2031-02-04"]` | `remove_day {"date":"2031-02-04"}` |

## Money

| Function | A | B |
| --- | --- | --- |
| Income | `["budget",800]` | `change_money {"field":"income","amount_gbp":800}` |
| Reserve | `["reserve",800]` | `change_money {"field":"reserve","amount_gbp":800}` |
| Fixed costs | `["costs",800]` | `change_money {"field":"fixed_costs","amount_gbp":800}` |
| Predicted spending | `["estimate",800]` | `change_money {"field":"predicted_spending","amount_gbp":800}` |
| Amount of another month | `["budget",900,"2031-05-01"]` | `change_money {"field":"income","amount_gbp":900,"month":"2031-05-01"}` |
| Pay into a goal | `["deposit","Rower",50]` | `save_for_goal {"goal":"Rower","amount_gbp":50,"direction":"in"}` |
| Take out of a goal | `["withdraw","Rower",20]` | `save_for_goal {"goal":"Rower","amount_gbp":20,"direction":"out"}` |
| One payment of a bill | `["editBill","Czynsz","2031-03-03","once",{"GBP":710,"date":"2031-03-05"}]` | `change_bill {"title":"Czynsz","date":"2031-03-03","scope":"once","amount_gbp":710,"new_date":"2031-03-05"}` |
| A bill from a date on | `["editBill","Czynsz","2031-03-03","future",{"GBP":720}]` | `change_bill {"title":"Czynsz","date":"2031-03-03","scope":"future","amount_gbp":720}` |
| Leave out a payment | `["editBill","Czynsz","2031-03-03","once",{"remove":true}]` | `change_bill {"title":"Czynsz","date":"2031-03-03","scope":"once","remove":true}` |

## Memory

| Function | A | B |
| --- | --- | --- |
| Remember | `["remember","Gram na flecie"]` | `change_note {"new_fact":"Gram na flecie"}` |
| Correct | `["replace","Lubię jazz","Lubię bluesa"]` | `change_note {"old_note":"Lubię jazz","new_fact":"Lubię bluesa"}` |
| Forget | `["forget","Lubię jazz"]` | `change_note {"old_note":"Lubię jazz"}` |

## Workspace

| Function | A | B |
| --- | --- | --- |
| Add a group to an area | `["group","Chór","Work"]` | `organise {"action":"add_group","name":"Chór","area":"Work"}` |
| Rename a group | `["rename","Kapela","Zespół"]` | `organise {"action":"rename_group","name":"Kapela","new_name":"Zespół"}` |
| Move a group | `["moveGroup","Kapela","Work"]` | `organise {"action":"move_group","name":"Kapela","area":"Work"}` |
| Remove a group | `["removeGroup","Kapela"]` | `organise {"action":"remove_group","name":"Kapela"}` |
| Type of a group | `["groupType","Kapela","Event"]` | `organise {"action":"group_type","name":"Kapela","kind":"Event"}` |
| Add an area | `["area","add","Dom"]` | `organise {"action":"add_area","name":"Dom"}` |
| Rename an area | `["area","rename","Work","Studio"]` | `organise {"action":"rename_area","name":"Work","new_name":"Studio"}` |
| Place an area | `["area","position","Work",1]` | `organise {"action":"place_area","name":"Work","position":1}` |
| Remove an area | `["area","remove","Work"]` | `organise {"action":"remove_area","name":"Work"}` |
| Hide a section | `["section","Insights","hide"]` | `organise {"action":"hide_section","name":"Insights"}` |
| Show a section | `["section","Insights","show"]` | `organise {"action":"show_section","name":"Insights"}` |

## Projects

| Function | A | B |
| --- | --- | --- |
| Project with its entries | `["project","Koncert","2031-08-01","Goal",["Raport","Pranie"]]` | `organise {"action":"add_project","name":"Koncert","due":"2031-08-01","kind":"Goal","entries":["Raport","Pranie"]}` |
| Trip | `["project","Wyjazd","2031-08-01","Trip"]` | `organise {"action":"add_project","name":"Wyjazd","due":"2031-08-01","kind":"Trip"}` |
| New deadline | `["deadline","Remont","2031-09-01"]` | `organise {"action":"project_deadline","name":"Remont","due":"2031-09-01"}` |

## Settings

| Function | A | B |
| --- | --- | --- |
| Travel | `["setting","travel",25]` | `organise {"action":"setting","name":"travel","value":25}` |
| Breaks | `["setting","rest",10]` | `organise {"action":"setting","name":"rest","value":10}` |
| Planning patterns | `["setting","patterns",true]` | `organise {"action":"setting","name":"patterns","value":true}` |
| Suggestions | `["setting","suggestions",false]` | `organise {"action":"setting","name":"suggestions","value":false}` |

## Draft

| Function | A | B |
| --- | --- | --- |
| Correct an entry by its number | `["move","#1",null,"21:00"]` | `change_entry {"title":"#1","time":"21:00"}` |
| Another entry with the same name | `["keep"]` `["Event","Kino","2031-02-05","20:00",30]` | `note_wishes {"intents":[{"words":"drugie kino","op":"Event"}],"draft":"separate"}` `create_entry {"kind":"Event","title":"Kino","date":"2031-02-05","time":"20:00","minutes":30}` |
| Discard | `["cancel"]` | `note_wishes {"intents":[{"words":"odrzuć","op":"talk"}],"draft":"discard"}` |
| Drop private reminders | `["cancel","private"]` | `note_wishes {"intents":[{"words":"bez leków","op":"talk"}],"draft":"discard_private"}` |

## Saved data

| Function | A | B |
| --- | --- | --- |
| Read finance | `["read","finance","2031-01-01"]` | `read_data {"topic":"finance","from":"2031-01-01"}` |
| Read goals | `["read","goals","Rower"]` | `read_data {"topic":"goals","words":"Rower"}` |
| Read schedule | `["read","schedule","2031-02-03","2031-02-05"]` | `read_data {"topic":"schedule","from":"2031-02-03","to":"2031-02-05"}` |
| Read entry | `["read","entry","raport"]` | `read_data {"topic":"entry","words":"raport"}` |
| Read notes | `["read","notes","jazz"]` | `read_data {"topic":"notes","words":"jazz"}` |
| Read projects | `["read","projects"]` | `read_data {"topic":"projects"}` |
| Read groups | `["read","groups"]` | `read_data {"topic":"groups"}` |
| Read draft | `["read","draft"]` | `read_data {"topic":"draft"}` |
