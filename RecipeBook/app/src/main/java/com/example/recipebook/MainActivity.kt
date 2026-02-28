package com.example.recipebook

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.recipebook.ui.theme.RecipeBookTheme

class MainActivity : ComponentActivity() {

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            RecipeBookTheme {
                val context = LocalContext.current
                val viewModel = remember { RecipeViewModel(context.applicationContext) }
                var showDialog by remember { mutableStateOf(false) }
                var showDeleteDialog by remember { mutableStateOf(false) }
                var recipeToDelete by remember { mutableStateOf<Recipe?>(null) }

                Scaffold(
                    topBar = {
                        TopAppBar(
                            title = {
                                Text(
                                    text = "📖 РЕЦЕПТНАЯ КНИГА",
                                    fontSize = 22.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            },
                            colors = TopAppBarDefaults.topAppBarColors(
                                containerColor = Color(0xFF1B5E20) // тёмно-зелёный
                            ),
                            actions = {
                                Button(
                                    onClick = { showDialog = true },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color(0xFFFF9800) // ярко-оранжевый
                                    )
                                ) {
                                    Text("+", fontSize = 20.sp, color = Color.White)
                                }
                            }
                        )
                    }
                ) { paddingValues ->
                    RecipeListScreen(
                        recipes = viewModel.recipes,
                        onRecipeClick = { recipe ->
                            val intent = Intent(this, DetailActivity::class.java).apply {
                                putExtra("RECIPE_ID", recipe.id)
                                putExtra("RECIPE_TITLE", recipe.title)
                                putExtra("RECIPE_DESCRIPTION", recipe.description)
                            }
                            startActivity(intent)
                        },
                        onRecipeLongClick = { recipe ->
                            recipeToDelete = recipe
                            showDeleteDialog = true
                        },
                        modifier = Modifier.padding(paddingValues)
                    )

                    // Диалог добавления рецепта
                    if (showDialog) {
                        AddRecipeDialog(
                            onDismiss = { showDialog = false },
                            onConfirm = { title, description ->
                                viewModel.addRecipe(title, description)
                                showDialog = false
                            }
                        )
                    }

                    // Диалог подтверждения удаления
                    if (showDeleteDialog && recipeToDelete != null) {
                        AlertDialog(
                            onDismissRequest = { showDeleteDialog = false },
                            title = { Text("Удаление рецепта") },
                            text = { Text("Вы уверены, что хотите удалить \"${recipeToDelete!!.title}\"?") },
                            confirmButton = {
                                Button(
                                    onClick = {
                                        viewModel.deleteRecipe(recipeToDelete!!.id)
                                        showDeleteDialog = false
                                        recipeToDelete = null
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = Color.Red)
                                ) {
                                    Text("Удалить", color = Color.White)
                                }
                            },
                            dismissButton = {
                                TextButton(onClick = { showDeleteDialog = false }) {
                                    Text("Отмена")
                                }
                            }
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun RecipeListScreen(
    recipes: List<Recipe>,
    onRecipeClick: (Recipe) -> Unit,
    onRecipeLongClick: (Recipe) -> Unit,
    modifier: Modifier = Modifier
) {
    LazyColumn(
        modifier = modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        items(recipes) { recipe ->
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
                    .combinedClickable(
                        onClick = { onRecipeClick(recipe) },
                        onLongClick = { onRecipeLongClick(recipe) }
                    ),
                colors = CardDefaults.cardColors(
                    containerColor = Color.White
                ),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
            ) {
                Box(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Text(
                        text = recipe.title,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF212121) // тёмно-серый, почти чёрный
                    )
                }
            }
        }
    }
}

@Composable
fun AddRecipeDialog(
    onDismiss: () -> Unit,
    onConfirm: (String, String) -> Unit
) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Новый рецепт", fontSize = 20.sp, fontWeight = FontWeight.Bold) },
        text = {
            Column {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Название") },
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Описание") },
                    modifier = Modifier.fillMaxWidth().height(120.dp)
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirm(title, description) },
                enabled = title.isNotBlank() && description.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1B5E20))
            ) {
                Text("Сохранить", color = Color.White)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Отмена")
            }
        }
    )
}