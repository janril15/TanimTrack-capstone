<?php
declare(strict_types=1);

require __DIR__ . '/common.php';

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($requestMethod, ['GET', 'POST', 'PUT'], true)) {
    header('Allow: GET, POST, PUT');
    json_response(['success' => false, 'message' => 'Method not allowed.'], 405);
}

start_app_session();
$sessionUser = session_user();
$pendingProfileUserId = $sessionUser === null ? pending_profile_user_id() : null;
$profileUserId = $sessionUser !== null ? $sessionUser['id'] : $pendingProfileUserId;
$isPendingProfileSetup = $sessionUser === null && $pendingProfileUserId !== null;
if ($profileUserId === null) {
    json_response(['success' => false, 'message' => 'Authentication is required.'], 401);
}

if ($requestMethod === 'POST') {
    $pdo = pdo_connection();
    $newPicture = save_profile_picture($_FILES['profile_picture'] ?? []);

    try {
        $lookup = $pdo->prepare('SELECT profile_picture FROM users WHERE id = :id LIMIT 1');
        $lookup->execute(['id' => $profileUserId]);
        $user = $lookup->fetch();
        if ($user === false) {
            delete_profile_picture($newPicture);
            $_SESSION = [];
            session_destroy();
            json_response(['success' => false, 'message' => 'Your session has expired. Please sign in again.'], 401);
        }

        $update = $pdo->prepare('UPDATE users SET profile_picture = :profile_picture WHERE id = :id');
        $update->execute(['profile_picture' => $newPicture, 'id' => $profileUserId]);
    } catch (PDOException $error) {
        delete_profile_picture($newPicture);
        error_log('TanimTrack profile picture update failed: ' . $error->getMessage());
        json_response(['success' => false, 'message' => 'Unable to save your profile picture right now.'], 503);
    }

    delete_profile_picture(is_string($user['profile_picture'] ?? null) ? $user['profile_picture'] : null);
    json_response([
        'success' => true,
        'profile_picture' => $newPicture,
    ]);
}

if ($requestMethod === 'PUT') {
    $data = read_json_request();
    $gardeningData = $data['gardening_profile'] ?? [];
    $errors = [];

    $barangays = [
        'Bagbaguin', 'Balasing', 'Buenavista', 'Bulac', 'Camangyanan', 'Catmon',
        'Caypombo', 'Caysio', 'Guyong', 'Lalakhan', 'Mag-asawang Sapa',
        'Mahabang Parang', 'Manggahan', 'Parada', 'Poblacion', 'Pulong Buhangin',
        'San Gabriel', 'San Jose Patag', 'San Vicente', 'Silangan', 'Sta. Clara',
        'Sta. Cruz', 'Tabing Bakod', 'Tumana',
    ];
    $barangay = is_string($data['barangay'] ?? null) ? trim($data['barangay']) : '';
    if (!in_array($barangay, $barangays, true)) {
        $errors['barangay'] = 'Select a barangay in Santa Maria, Bulacan.';
    }

    if (!is_array($gardeningData)) {
        $errors['gardening_profile'] = 'Submit valid gardening profile information.';
        $gardeningData = [];
    }

    $multiSelectOptions = [
        'current_gardening_practices' => [
            'Watering', 'Weeding', 'Pruning', 'Fertilizing/composting',
            'Pest and disease management', 'Other',
        ],
        'common_plant_problems' => [
            'Plant diseases', 'Pest problems', 'No known problems', 'Not sure', 'Other',
        ],
        'weather_related_risks' => [
            'Heavy rain/flooding', 'Dry periods/water shortage', 'Extreme heat',
            'Strong winds/typhoons', 'None experienced', 'Not sure', 'Other',
        ],
    ];
    $profile = [];
    foreach ($multiSelectOptions as $key => $allowedOptions) {
        $values = $gardeningData[$key] ?? [];
        if (!is_array($values)) {
            $errors[$key] = 'Choose valid options.';
            $values = [];
        }
        $selected = [];
        foreach ($values as $value) {
            if (!is_string($value) || !in_array($value, $allowedOptions, true)) {
                $errors[$key] = 'Choose valid options.';
                continue;
            }
            if (!in_array($value, $selected, true)) {
                $selected[] = $value;
            }
        }
        $profile[$key] = $selected;
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => 'Please correct the highlighted profile information.',
            'errors' => $errors,
        ], 422);
    }

    try {
        $pdo = pdo_connection();
        $update = $pdo->prepare(
            'UPDATE users
             SET barangay = :barangay,
                 municipality = :municipality,
                 province = :province,
                 profile_setup_completed_at = COALESCE(profile_setup_completed_at, UTC_TIMESTAMP()),
                 gardening_profile = JSON_MERGE_PATCH(
                     COALESCE(gardening_profile, JSON_OBJECT()),
                     CAST(:gardening_profile AS JSON)
                 )
             WHERE id = :id'
        );
        $update->execute([
            'barangay' => $barangay,
            'municipality' => 'Santa Maria',
            'province' => 'Bulacan',
            'gardening_profile' => json_encode($profile, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'id' => $profileUserId,
        ]);
        if ($update->rowCount() === 0) {
            $lookup = $pdo->prepare('SELECT id FROM users WHERE id = :id LIMIT 1');
            $lookup->execute(['id' => $profileUserId]);
            if ($lookup->fetchColumn() === false) {
                $_SESSION = [];
                session_destroy();
                json_response(['success' => false, 'message' => 'Your session has expired. Please sign in again.'], 401);
            }
        }
        $savedProfile = profile_response($pdo, $profileUserId);
        if ($savedProfile === null) {
            $_SESSION = [];
            session_destroy();
            json_response(['success' => false, 'message' => 'Your session has expired. Please sign in again.'], 401);
        }
    } catch (PDOException $error) {
        error_log('TanimTrack profile update failed: ' . $error->getMessage());
        json_response(['success' => false, 'message' => 'Unable to save your profile right now.'], 503);
    } catch (JsonException $error) {
        error_log('TanimTrack profile data could not be encoded: ' . $error->getMessage());
        json_response(['success' => false, 'message' => 'Unable to save your profile right now.'], 500);
    }

    if ($isPendingProfileSetup) {
        clear_pending_profile_setup();
    }
    json_response([
        'success' => true,
        'profile' => $savedProfile,
        'login_required' => $isPendingProfileSetup,
    ]);
}

try {
    $profile = profile_response(pdo_connection(), $profileUserId);
} catch (PDOException $error) {
    error_log('TanimTrack profile lookup failed: ' . $error->getMessage());
    json_response(['success' => false, 'message' => 'Unable to load your account information right now.'], 503);
} catch (JsonException $error) {
    error_log('TanimTrack gardening profile could not be decoded: ' . $error->getMessage());
    json_response(['success' => false, 'message' => 'Unable to load your profile right now.'], 500);
}

if ($profile === null) {
    $_SESSION = [];
    session_destroy();
    json_response(['success' => false, 'message' => 'Your session has expired. Please sign in again.'], 401);
}

json_response(['success' => true, 'profile' => $profile]);

function profile_response(PDO $pdo, int $userId): ?array
{
    $statement = $pdo->prepare(
        'SELECT id, full_name, respondent_name, email, age, gender, barangay,
                municipality, province, gardening_profile, created_at, profile_picture
         FROM users WHERE id = :id LIMIT 1'
    );
    $statement->execute(['id' => $userId]);
    $user = $statement->fetch();
    if ($user === false) {
        return null;
    }

    $gardeningProfile = $user['gardening_profile'] === null
        ? []
        : json_decode((string) $user['gardening_profile'], true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($gardeningProfile)) {
        throw new JsonException('Gardening profile must decode to an object.');
    }

    $location = null;
    if (is_string($user['barangay']) && $user['barangay'] !== ''
        && is_string($user['municipality']) && $user['municipality'] !== ''
        && is_string($user['province']) && $user['province'] !== ''
    ) {
        $location = sprintf(
            'Barangay %s, %s, %s.',
            $user['barangay'],
            $user['municipality'],
            $user['province']
        );
    }

    return [
        'id' => (int) $user['id'],
        'full_name' => (string) $user['full_name'],
        'respondent_name' => is_string($user['respondent_name']) ? $user['respondent_name'] : null,
        'email' => (string) $user['email'],
        'age' => $user['age'] === null ? null : (int) $user['age'],
        'gender' => is_string($user['gender']) ? $user['gender'] : null,
        'barangay' => is_string($user['barangay']) ? $user['barangay'] : null,
        'municipality' => is_string($user['municipality']) ? $user['municipality'] : null,
        'province' => is_string($user['province']) ? $user['province'] : null,
        'location' => $location,
        'gardening_profile' => (object) $gardeningProfile,
        'created_at' => $user['created_at'],
        'profile_picture' => is_string($user['profile_picture']) ? $user['profile_picture'] : null,
    ];
}
