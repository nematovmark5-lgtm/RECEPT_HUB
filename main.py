import os
import shutil
import uuid
from datetime import datetime

import mysql.connector
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Depends, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

# Настройки
SECRET_KEY = "supersecretkey123"
UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

app = FastAPI()
app.add_middleware(SessionMiddleware, secret_key=SECRET_KEY)

# Раздаём загруженные картинки
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# Главная страница
@app.get("/")
async def read_index():
    return FileResponse("static/index.html")

# Статика (CSS, JS, manifest, sw, иконки)
app.mount("/static", StaticFiles(directory="static"), name="static")

# --- Подключение к БД ---
DB_CONFIG = {
    "host": "localhost",
    "user": "Mark",
    "password": "0987654321",          # укажите свой пароль
    "database": "recipe_hab",
    "autocommit": True
}

def get_db():
    conn = mysql.connector.connect(**DB_CONFIG)
    try:
        yield conn
    finally:
        conn.close()

# --- Вспомогательные функции ---
def get_current_user(request: Request, db=Depends(get_db)):
    user_id = request.session.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")
    cursor = db.cursor(dictionary=True)
    cursor.execute("SELECT id, email, full_name, profile_picture FROM users WHERE id = %s", (user_id,))
    user = cursor.fetchone()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# -------------------- Эндпоинты --------------------

# Регистрация
@app.post("/api/register")
async def register(
    email: str = Form(...),
    password: str = Form(...),
    full_name: str = Form(...),
    profile_picture: UploadFile = File(None),
    db=Depends(get_db)
):
    cursor = db.cursor(dictionary=True)
    cursor.execute("SELECT id FROM users WHERE email = %s", (email,))
    if cursor.fetchone():
        raise HTTPException(status_code=400, detail="Email already exists")
    
    pic_path = None
    if profile_picture:
        ext = os.path.splitext(profile_picture.filename)[1]
        filename = f"user_{uuid.uuid4().hex}{ext}"
        filepath = os.path.join(UPLOAD_DIR, filename)
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(profile_picture.file, buffer)
        pic_path = f"/uploads/{filename}"
    
    # Пароль сохраняем в открытом виде (как просили)
    cursor.execute(
        "INSERT INTO users (email, password_hash, full_name, profile_picture) VALUES (%s, %s, %s, %s)",
        (email, password, full_name, pic_path)
    )
    db.commit()
    return {"message": "User created"}

# Вход
@app.post("/api/login")
async def login(email: str = Form(...), password: str = Form(...), request: Request = None, db=Depends(get_db)):
    cursor = db.cursor(dictionary=True)
    cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
    user = cursor.fetchone()
    if not user or user["password_hash"] != password:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    request.session["user_id"] = user["id"]
    return {"id": user["id"], "email": user["email"], "full_name": user["full_name"], "profile_picture": user["profile_picture"]}

# Выход
@app.post("/api/logout")
async def logout(request: Request):
    request.session.clear()
    return {"message": "Logged out"}

# Текущий пользователь
@app.get("/api/me")
async def me(request: Request, db=Depends(get_db)):
    try:
        user = get_current_user(request, db)
        return user
    except HTTPException:
        return JSONResponse(status_code=401, content={"detail": "Not authenticated"})

# Обновление профиля
@app.put("/api/users/me")
async def update_profile(
    full_name: str = Form(...),
    profile_picture: UploadFile = File(None),
    request: Request = None,
    db=Depends(get_db)
):
    user = get_current_user(request, db)
    pic_path = user["profile_picture"]
    
    if profile_picture:
        # Удаляем старое фото, если есть
        if pic_path:
            old_path = pic_path.replace("/uploads/", "")
            old_full = os.path.join(UPLOAD_DIR, old_path)
            if os.path.exists(old_full):
                os.remove(old_full)
        # Сохраняем новое
        ext = os.path.splitext(profile_picture.filename)[1]
        filename = f"user_{uuid.uuid4().hex}{ext}"
        filepath = os.path.join(UPLOAD_DIR, filename)
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(profile_picture.file, buffer)
        pic_path = f"/uploads/{filename}"
    
    cursor = db.cursor()
    cursor.execute(
        "UPDATE users SET full_name = %s, profile_picture = %s WHERE id = %s",
        (full_name, pic_path, user["id"])
    )
    db.commit()
    return {"message": "Profile updated"}

# Мои рецепты
@app.get("/api/recipes/my")
async def my_recipes(request: Request, db=Depends(get_db)):
    user = get_current_user(request, db)
    cursor = db.cursor(dictionary=True)
    cursor.execute("""
        SELECT id, title, description, image_path, created_at, published
        FROM recipes
        WHERE user_id = %s
        ORDER BY created_at DESC
    """, (user["id"],))
    recipes = cursor.fetchall()
    return recipes

# Все опубликованные рецепты
@app.get("/api/recipes/published")
async def published_recipes(request: Request, db=Depends(get_db)):
    current_user = None
    try:
        current_user = get_current_user(request, db)
    except HTTPException:
        pass

    cursor = db.cursor(dictionary=True)
    query = """
        SELECT 
            r.*,
            u.full_name as author_name,
            u.profile_picture as author_picture,
            (SELECT COUNT(*) FROM likes WHERE recipe_id = r.id) as likes_count,
            %s as liked_by_me
        FROM recipes r
        JOIN users u ON r.user_id = u.id
        WHERE r.published = TRUE
        ORDER BY r.created_at DESC
    """
    cursor.execute(query, (False,))
    recipes = cursor.fetchall()
    
    if current_user:
        recipe_ids = [r["id"] for r in recipes]
        if recipe_ids:
            placeholders = ",".join(["%s"] * len(recipe_ids))
            cursor.execute(f"SELECT recipe_id FROM likes WHERE user_id = %s AND recipe_id IN ({placeholders})", 
                          (current_user["id"], *recipe_ids))
            liked_ids = {row["recipe_id"] for row in cursor.fetchall()}
            for r in recipes:
                r["liked_by_me"] = r["id"] in liked_ids
    return recipes

# Создать рецепт
@app.post("/api/recipes")
async def create_recipe(
    title: str = Form(...),
    description: str = Form(...),
    image: UploadFile = File(None),
    request: Request = None,
    db=Depends(get_db)
):
    user = get_current_user(request, db)
    image_path = None
    if image:
        ext = os.path.splitext(image.filename)[1]
        filename = f"recipe_{uuid.uuid4().hex}{ext}"
        filepath = os.path.join(UPLOAD_DIR, filename)
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        image_path = f"/uploads/{filename}"
    
    cursor = db.cursor()
    cursor.execute(
        "INSERT INTO recipes (user_id, title, description, image_path) VALUES (%s, %s, %s, %s)",
        (user["id"], title, description, image_path)
    )
    db.commit()
    return {"id": cursor.lastrowid, "message": "Recipe created"}

# Получить один рецепт
@app.get("/api/recipes/{recipe_id}")
async def get_recipe(recipe_id: int, request: Request, db=Depends(get_db)):
    current_user = None
    try:
        current_user = get_current_user(request, db)
    except:
        pass
    cursor = db.cursor(dictionary=True)
    cursor.execute("""
        SELECT r.*, u.full_name as author_name, u.profile_picture as author_picture
        FROM recipes r
        JOIN users u ON r.user_id = u.id
        WHERE r.id = %s
    """, (recipe_id,))
    recipe = cursor.fetchone()
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    
    cursor.execute("SELECT COUNT(*) as cnt FROM likes WHERE recipe_id = %s", (recipe_id,))
    recipe["likes_count"] = cursor.fetchone()["cnt"]
    if current_user:
        cursor.execute("SELECT id FROM likes WHERE user_id = %s AND recipe_id = %s", (current_user["id"], recipe_id))
        recipe["liked_by_me"] = cursor.fetchone() is not None
    else:
        recipe["liked_by_me"] = False
    return recipe

# Обновить рецепт
@app.put("/api/recipes/{recipe_id}")
async def update_recipe(
    recipe_id: int,
    title: str = Form(...),
    description: str = Form(...),
    published: bool = Form(False),
    image: UploadFile = File(None),
    request: Request = None,
    db=Depends(get_db)
):
    user = get_current_user(request, db)
    cursor = db.cursor(dictionary=True)
    cursor.execute("SELECT user_id, image_path FROM recipes WHERE id = %s", (recipe_id,))
    recipe = cursor.fetchone()
    if not recipe or recipe["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Not your recipe")
    
    image_path = recipe["image_path"]
    if image:
        if recipe["image_path"]:
            old_path = recipe["image_path"].replace("/uploads/", "")
            old_full = os.path.join(UPLOAD_DIR, old_path)
            if os.path.exists(old_full):
                os.remove(old_full)
        ext = os.path.splitext(image.filename)[1]
        filename = f"recipe_{uuid.uuid4().hex}{ext}"
        filepath = os.path.join(UPLOAD_DIR, filename)
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        image_path = f"/uploads/{filename}"
    
    cursor.execute(
        "UPDATE recipes SET title=%s, description=%s, image_path=%s, published=%s WHERE id=%s",
        (title, description, image_path, published, recipe_id)
    )
    db.commit()
    return {"message": "Recipe updated"}

# Опубликовать
@app.post("/api/recipes/{recipe_id}/publish")
async def publish_recipe(recipe_id: int, request: Request, db=Depends(get_db)):
    user = get_current_user(request, db)
    cursor = db.cursor()
    cursor.execute("SELECT user_id FROM recipes WHERE id = %s", (recipe_id,))
    res = cursor.fetchone()
    if not res or res[0] != user["id"]:
        raise HTTPException(status_code=403, detail="Not your recipe")
    cursor.execute("UPDATE recipes SET published = TRUE WHERE id = %s", (recipe_id,))
    db.commit()
    return {"message": "Recipe published"}

# Лайк/дизлайк
@app.post("/api/recipes/{recipe_id}/like")
async def like_recipe(recipe_id: int, request: Request, db=Depends(get_db)):
    user = get_current_user(request, db)
    cursor = db.cursor()
    cursor.execute("SELECT id FROM recipes WHERE id = %s", (recipe_id,))
    if not cursor.fetchone():
        raise HTTPException(status_code=404, detail="Recipe not found")
    
    cursor.execute("SELECT id FROM likes WHERE user_id = %s AND recipe_id = %s", (user["id"], recipe_id))
    like = cursor.fetchone()
    if like:
        cursor.execute("DELETE FROM likes WHERE id = %s", (like[0],))
        liked = False
    else:
        cursor.execute("INSERT INTO likes (user_id, recipe_id) VALUES (%s, %s)", (user["id"], recipe_id))
        liked = True
    db.commit()
    
    cursor.execute("SELECT COUNT(*) as cnt FROM likes WHERE recipe_id = %s", (recipe_id,))
    likes_count = cursor.fetchone()[0]
    return {"liked": liked, "likes_count": likes_count}

# Профиль пользователя (с суммой лайков)
@app.get("/api/users/{user_id}/profile")
async def user_profile(user_id: int, db=Depends(get_db)):
    cursor = db.cursor(dictionary=True)
    cursor.execute("SELECT id, full_name, profile_picture FROM users WHERE id = %s", (user_id,))
    user = cursor.fetchone()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    cursor.execute("""
        SELECT COUNT(*) as total_likes
        FROM likes l
        JOIN recipes r ON l.recipe_id = r.id
        WHERE r.user_id = %s
    """, (user_id,))
    total_likes = cursor.fetchone()["total_likes"]
    user["total_likes"] = total_likes
    return user

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8005)