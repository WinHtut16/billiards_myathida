-- Seed data: 3 pool tables, menu categories & items.
-- Prices are illustrative — the client is still surveying rates; edit
-- via /settings (table rate) and /menu (item prices) once decided.

insert into pool_tables (name, display_order) values
  ('Pool Table 1', 1),
  ('Pool Table 2', 2),
  ('Pool Table 3', 3);

with cats as (
  insert into menu_categories (name_en, name_my, display_order) values
    ('Drinks', 'အချိုရည်', 1),
    ('Snacks', 'အဆာပြေ', 2),
    ('Food', 'အစားအစာ', 3)
  returning id, name_en
)
insert into menu_items (category_id, name_en, name_my, price, stock_qty, low_stock_threshold)
select c.id, v.name_en, v.name_my, v.price, v.stock_qty, v.low_stock_threshold
from cats c
join (values
  ('Drinks', 'Drinking Water', 'သောက်ရေ', 500, 64, 12),
  ('Drinks', 'Myanmar Beer', 'မြန်မာဘီယာ', 3000, 9, 12),
  ('Drinks', 'Coca-Cola', 'ကိုကာကိုလာ', 1000, 38, 12),
  ('Drinks', 'Green Tea', 'လက်ဖက်ရည်စိမ်း', 300, 50, 10),
  ('Drinks', 'Red Bull', 'ရက်ဘူး', 1500, 6, 10),
  ('Drinks', 'Coffee', 'ကော်ဖီ', 1000, 28, 8),
  ('Snacks', 'Roasted Peanuts', 'မြေပဲလှော်', 1500, 20, 8),
  ('Snacks', 'Potato Chips', 'အာလူးကြော်', 1000, 24, 8),
  ('Snacks', 'Samosa', 'စမူဆာ', 500, 33, 10),
  ('Food', 'Fried Rice', 'ထမင်းကြော်', 3500, 16, 5),
  ('Food', 'Fried Noodles', 'ခေါက်ဆွဲကြော်', 3000, 13, 5)
) as v(cat_name, name_en, name_my, price, stock_qty, low_stock_threshold)
on v.cat_name = c.name_en;

update app_settings set business_name = 'MyaThida Billiards' where id = true;
